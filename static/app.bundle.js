const {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  memo
} = React;
const Camera = props => React.createElement("span", props, "\uD83D\uDCF7");
const Search = props => React.createElement("span", props, "\uD83D\uDD0D");
const MapPin = props => React.createElement("span", props, "\uD83D\uDCCD");
const BarChart3 = props => React.createElement("span", props, "\uD83D\uDCCA");
const ChevronLeft = props => React.createElement("span", props, "\u25C0");
const X = props => React.createElement("span", props, "\u2716");
const MapIcon = props => React.createElement("span", props, "\uD83D\uDDFA\uFE0F");
const User = props => React.createElement("span", props, "\uD83D\uDC64");
const LogOut = props => React.createElement("span", props, "\uD83D\uDEAA");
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
      rootMargin: '50px'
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
  return React.createElement("div", {
    ref: imgRef,
    className: `relative ${className}`,
    onClick: onClick
  }, React.createElement("img", {
    src: imageSrc,
    alt: alt,
    className: `w-full h-full object-cover transition-opacity duration-300 ${isLoading ? 'opacity-50' : 'opacity-100'}`,
    loading: "lazy"
  }), isLoading && React.createElement("div", {
    className: "absolute inset-0 flex items-center justify-center bg-gray-200"
  }, React.createElement("div", {
    className: "animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"
  })));
});
const LeafletMap = ({
  observations,
  onMarkerClick
}) => {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;
    const timer = setTimeout(() => {
      setMapReady(true);
    }, 100);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current || !mapReady) return;
    let centerLat = 46.603354;
    let centerLng = 1.888334;
    if (observations.length > 0) {
      const avgLat = observations.reduce((sum, obs) => sum + obs.photo.coordinates.lat, 0) / observations.length;
      const avgLng = observations.reduce((sum, obs) => sum + obs.photo.coordinates.lng, 0) / observations.length;
      centerLat = avgLat;
      centerLng = avgLng;
    }
    const map = L.map(mapRef.current).setView([centerLat, centerLng], observations.length > 0 ? 10 : 6);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);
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
  return React.createElement("div", {
    ref: mapRef,
    style: {
      width: '100%',
      height: '100%',
      minHeight: '300px'
    }
  });
};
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
    const map = L.map(mapRef.current).setView([startLat, startLng], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);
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
      alert('Erreur lors de la recherche de lieu');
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
  return React.createElement("div", {
    className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4"
  }, React.createElement("div", {
    className: "bg-white rounded-lg max-w-3xl w-full h-full sm:h-auto sm:max-h-[90vh] flex flex-col overflow-hidden"
  }, React.createElement("div", {
    className: "bg-red-600 text-white p-3 sm:p-4 flex items-center justify-between flex-shrink-0"
  }, React.createElement("h3", {
    className: "text-base sm:text-lg font-bold"
  }, "S\xE9lectionner un point GPS"), React.createElement("button", {
    onClick: onClose,
    className: "text-white hover:text-red-200"
  }, React.createElement(X, {
    size: 24
  }))), React.createElement("div", {
    className: "p-3 sm:p-4 bg-blue-50 flex-shrink-0"
  }, React.createElement("p", {
    className: "text-xs sm:text-sm text-gray-700 mb-2"
  }, "\uD83D\uDCCD Cliquez sur la carte pour placer un marqueur ou d\xE9placez-le"), React.createElement("form", {
    onSubmit: handleSearch,
    className: "relative mb-2"
  }, React.createElement("input", {
    type: "text",
    value: searchQuery,
    onChange: e => setSearchQuery(e.target.value),
    placeholder: "Rechercher un lieu (ville, adresse...)",
    className: "w-full p-2 pr-20 border-2 border-blue-300 rounded-lg text-sm focus:outline-none focus:border-blue-500"
  }), React.createElement("button", {
    type: "submit",
    disabled: isSearching || !searchQuery.trim(),
    className: "absolute right-1 top-1 bg-blue-500 text-white px-3 py-1 rounded text-xs font-bold hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed"
  }, isSearching ? '...' : '🔍')), searchResults.length > 0 && React.createElement("div", {
    className: "bg-white border-2 border-blue-300 rounded-lg max-h-32 overflow-y-auto mb-2"
  }, searchResults.map((result, idx) => React.createElement("button", {
    key: idx,
    onClick: () => selectSearchResult(result),
    className: "w-full text-left p-2 text-xs hover:bg-blue-100 border-b border-gray-200 last:border-b-0"
  }, React.createElement("div", {
    className: "font-semibold"
  }, result.display_name)))), selectedCoords && React.createElement("p", {
    className: "text-xs text-gray-600"
  }, "Coordonn\xE9es: ", selectedCoords.lat.toFixed(6), ", ", selectedCoords.lng.toFixed(6))), React.createElement("div", {
    ref: mapRef,
    className: "flex-1 min-h-0",
    style: {
      minHeight: '200px'
    }
  }), React.createElement("div", {
    className: "p-3 sm:p-4 flex gap-2 border-t flex-shrink-0 bg-white"
  }, React.createElement("button", {
    onClick: onClose,
    className: "flex-1 bg-gray-300 text-gray-700 py-2 sm:py-3 rounded-lg font-bold hover:bg-gray-400 transition text-sm sm:text-base"
  }, "Annuler"), React.createElement("button", {
    onClick: handleConfirm,
    disabled: !selectedCoords,
    className: "flex-1 bg-green-500 text-white py-2 sm:py-3 rounded-lg font-bold hover:bg-green-600 transition disabled:bg-gray-300 disabled:cursor-not-allowed text-sm sm:text-base"
  }, "Confirmer"))));
};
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
  const [view, setView] = useState('list');
  const [selectedBird, setSelectedBird] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [authError, setAuthError] = useState('');
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [editPhotoIndex, setEditPhotoIndex] = useState(null);
  const [theme, setTheme] = useState('dark');
  const [showPassword, setShowPassword] = useState(false);
  const [shareToken, setShareToken] = useState(null);
  const [showMap, setShowMap] = useState(true);
  const [adminStats, setAdminStats] = useState(null);
  const [adminMessages, setAdminMessages] = useState(null);
  const [geoFilter, setGeoFilter] = useState({
    country: '',
    region: ''
  });
  const [geoDisplayMode, setGeoDisplayMode] = useState('all');
  const [imageViewer, setImageViewer] = useState(null);
  const [galleryPage, setGalleryPage] = useState(1);
  const PHOTOS_PER_PAGE = 12;
  const [debugLogs, setDebugLogs] = useState([]);
  const [settings, setSettings] = useState({
    numberingMode: 'alphabetical',
    defaultCountry: '',
    defaultRegion: ''
  });
  const [showDropdownMenu, setShowDropdownMenu] = useState(false);
  const [captureData, setCaptureData] = useState({
    photo: null,
    photoPreview: null,
    date: new Date().toISOString().split('T')[0],
    location: '',
    coordinates: null,
    sex: '',
    note: ''
  });
  const [profilePhoto, setProfilePhoto] = useState(null);
  const [visitCount, setVisitCount] = useState(0);
  const [profileListed, setProfileListed] = useState(true);
  const [showProfilePhotoPicker, setShowProfilePhotoPicker] = useState(false);
  const [adminViewedPhotos, setAdminViewedPhotos] = useState(null);
  const [activeStory, setActiveStory] = useState(null);
  const [storyTemplate, setStoryTemplate] = useState('classic');
  const [storyBusy, setStoryBusy] = useState(false);
  const [photosLoaded, setPhotosLoaded] = useState(false);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [photosError, setPhotosError] = useState(false);
  useEffect(() => {
    checkUserSession();
  }, []);
  useEffect(() => {
    fetch('static/oiseau.json').catch(() => {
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
      const getRegionPriority = bird => {
        const regions = bird.regions || [];
        if (regions.includes('France')) return 1;
        if (regions.includes('Europe')) return 2;
        if (regions.includes('Afrique')) return 3;
        if (regions.includes('Asie')) return 4;
        if (regions.includes('Proche-Orient')) return 5;
        if (regions.includes('Amérique du Nord')) return 6;
        if (regions.includes('Océanie')) return 7;
        return 8;
      };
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
        const regionDiff = getRegionPriority(a) - getRegionPriority(b);
        if (regionDiff !== 0) return regionDiff;
        return a.nom_francais.localeCompare(b.nom_francais);
      }).map((bird, idx) => ({
        ...bird,
        number: String(idx + 1).padStart(3, '0'),
        regionName: getRegionName(bird)
      }));
      setBirds(sortedBirds);
    });
  }, []);
  useEffect(() => {
    if (user) {
      loadDiscoveries();
    }
  }, [user]);
  useEffect(() => {
    if (view === 'share' && user) {
      loadShareToken();
    }
  }, [view, user]);
  useEffect(() => {
    if (view === 'admin' && user?.is_admin) {
      loadAdminStats();
      loadAdminMessages();
    }
  }, [view, user]);
  useEffect(() => {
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
      setShowMap(data.show_map !== 0);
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
  const loadDiscoveries = async () => {
    try {
      const response = await fetch('/api/discoveries/metadata', {
        credentials: 'same-origin'
      });
      if (response.ok) {
        const meta = await response.json();
        const light = {};
        Object.entries(meta.birds || {}).forEach(([num, b]) => {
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
      fallbackLoadDiscoveries();
    }
  };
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
  useEffect(() => {
    const photoViews = ['detail', 'gallery', 'stats', 'map', 'capture', 'edit'];
    if (user && photoViews.includes(view)) {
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
        alert(`❌ Erreur ${response.status}: ${errorData.error}`);
        return;
      }
      addDebugLog('✅ Sauvegarde réussie');
    } catch (error) {
      addDebugLog(`❌ ${error.name}: ${error.message}`, 'error');
      addDebugLog(`Stack: ${error.stack}`, 'error');
      alert(`❌ ${error.name}: ${error.message}`);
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
        alert('✅ Photo de profil mise à jour !');
      } else {
        alert('❌ ' + (data.error || 'Erreur'));
      }
    } catch (error) {
      console.error('Erreur:', error);
      alert('❌ Erreur lors de la mise à jour de la photo de profil');
    }
  };
  const clearProfilePhoto = async () => {
    if (!confirm('Retirer votre photo de profil ?')) return;
    try {
      const response = await fetch('/api/profile/photo', {
        method: 'DELETE',
        credentials: 'same-origin'
      });
      if (response.ok) {
        setProfilePhoto(null);
        alert('Photo de profil retirée.');
      }
    } catch (error) {
      console.error('Erreur:', error);
    }
  };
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
  const uploadProfilePhoto = e => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('❌ Veuillez choisir une image');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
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
          alert('✅ Photo de profil mise à jour !');
        } else {
          alert('❌ ' + (data.error || 'Erreur'));
        }
      } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur lors de l\'envoi de la photo de profil');
      }
      e.target.value = '';
    };
    reader.readAsDataURL(file);
  };
  const storyTemplates = [{
    id: 'classic',
    name: 'Classique',
    emoji: '🎨',
    build: (ctx, img, bird, photoData, user) => {
      const grad = ctx.createLinearGradient(0, 0, 0, 1920);
      grad.addColorStop(0, '#ef4444');
      grad.addColorStop(1, '#7c3aed');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1920);
      drawCover(ctx, img, 0, 0, 1080, 1080);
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
      drawCover(ctx, img, 0, 0, 1080, 1920);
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
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 1080, 1920);
      drawCover(ctx, img, 140, 180, 800, 800);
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
      const g = ctx.createLinearGradient(0, 0, 0, 1920);
      g.addColorStop(0, '#0f172a');
      g.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1080, 1920);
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
  const renderStory = (templateId, photoData, bird) => new Promise(resolve => {
    const template = storyTemplates.find(t => t.id === templateId) || storyTemplates[0];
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
  const downloadStory = async (templateId, photoData, bird) => {
    const blob = await renderStory(templateId, photoData, bird);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `birdex-story-${bird.number}.jpg`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
  };
  const shareStory = async (templateId, photoData, bird) => {
    const blob = await renderStory(templateId, photoData, bird);
    const file = new File([blob], `birdex-story-${bird.number}.jpg`, {
      type: 'image/jpeg'
    });
    const shareData = {
      files: [file],
      title: `${bird.nom_francais} - Birdex`,
      text: `Découverte ${bird.nom_francais} (${bird.nom_scientifique}) sur Birdex ! 🦅`
    };
    if (navigator.canShare && navigator.canShare({
      files: [file]
    })) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.error('Erreur partage:', err);
      }
    }
    downloadStory(templateId, photoData, bird);
  };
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
  const handleDeletePhoto = () => {
    if (!selectedBird || editPhotoIndex === null) return;
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette observation ?')) return;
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
  const photoViewsNeedingData = ['detail', 'gallery', 'stats', 'map', 'capture', 'edit'];
  if (user && photoViewsNeedingData.includes(view) && !photosLoaded && !photosError) {
    return React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4 flex items-center justify-center`
    }, React.createElement("div", {
      className: "text-center"
    }, React.createElement("div", {
      className: "text-5xl mb-4"
    }, "\u23F3"), React.createElement("p", {
      className: `${currentTheme.text}`
    }, "Chargement de vos photos...")));
  }
  if (view === 'auth') {
    return React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4 flex items-center justify-center`
    }, React.createElement("div", {
      className: "max-w-md w-full"
    }, React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, React.createElement("div", {
      className: "flex items-center justify-center gap-3 mb-4"
    }, React.createElement("div", {
      className: "w-16 h-16 bg-blue-400 rounded-full border-4 border-white shadow-lg relative"
    }, React.createElement("div", {
      className: "absolute inset-2 bg-blue-300 rounded-full"
    }), React.createElement("div", {
      className: "absolute inset-3 bg-white rounded-full opacity-30"
    })), React.createElement("div", null, React.createElement("h1", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "BIRDEX"), React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, "Version Naturaliste"))), React.createElement("div", {
      className: "mt-4 flex gap-2 justify-center"
    }, Object.keys(themes).map(themeKey => React.createElement("button", {
      key: themeKey,
      onClick: () => setTheme(themeKey),
      className: `px-3 py-1 rounded text-xs font-bold transition ${theme === themeKey ? 'bg-white bg-opacity-30 text-white' : 'bg-black bg-opacity-20 text-white opacity-60 hover:opacity-100'}`
    }, themes[themeKey].name)))), React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6`
    }, React.createElement("div", {
      className: "flex gap-2 mb-6"
    }, React.createElement("button", {
      onClick: () => setAuthMode('login'),
      className: `flex-1 py-2 px-4 rounded font-bold transition ${authMode === 'login' ? currentTheme.btnPrimary : currentTheme.btnSecondary}`
    }, "Connexion"), React.createElement("button", {
      onClick: () => setAuthMode('register'),
      className: `flex-1 py-2 px-4 rounded font-bold transition ${authMode === 'register' ? currentTheme.btnPrimary : currentTheme.btnSecondary}`
    }, "Inscription")), authError && React.createElement("div", {
      className: "bg-red-100 border-2 border-red-400 text-red-700 p-3 rounded mb-4"
    }, authError), authMode === 'login' ? React.createElement("form", {
      onSubmit: handleLogin,
      className: "space-y-4"
    }, React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Nom d'utilisateur"), React.createElement("input", {
      type: "text",
      name: "username",
      required: true,
      className: "w-full p-2 border-2 border-gray-300 rounded focus:outline-none focus:border-red-500",
      placeholder: "Votre nom d'utilisateur"
    })), React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Mot de passe"), React.createElement("div", {
      className: "relative"
    }, React.createElement("input", {
      type: showPassword ? "text" : "password",
      name: "password",
      required: true,
      className: "w-full p-2 pr-10 border-2 border-gray-300 rounded focus:outline-none focus:border-red-500",
      placeholder: "Votre mot de passe"
    }), React.createElement("button", {
      type: "button",
      onClick: () => setShowPassword(!showPassword),
      className: "absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700",
      title: showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"
    }, showPassword ? '🙈' : '👁️'))), React.createElement("button", {
      type: "submit",
      className: `w-full ${currentTheme.btnPrimary} py-3 rounded-lg font-bold transition`
    }, "Se connecter")) : React.createElement("form", {
      onSubmit: handleRegister,
      className: "space-y-4"
    }, React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Nom d'utilisateur"), React.createElement("input", {
      type: "text",
      name: "username",
      required: true,
      minLength: "3",
      className: "w-full p-2 border-2 border-gray-300 rounded focus:outline-none focus:border-red-500",
      placeholder: "Minimum 3 caract\xE8res"
    })), React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Mot de passe"), React.createElement("div", {
      className: "relative"
    }, React.createElement("input", {
      type: showPassword ? "text" : "password",
      name: "password",
      required: true,
      minLength: "6",
      className: "w-full p-2 pr-10 border-2 border-gray-300 rounded focus:outline-none focus:border-red-500",
      placeholder: "Minimum 6 caract\xE8res"
    }), React.createElement("button", {
      type: "button",
      onClick: () => setShowPassword(!showPassword),
      className: "absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700",
      title: showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"
    }, showPassword ? '🙈' : '👁️'))), React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Confirmer le mot de passe"), React.createElement("div", {
      className: "relative"
    }, React.createElement("input", {
      type: showPassword ? "text" : "password",
      name: "confirmPassword",
      required: true,
      minLength: "6",
      className: "w-full p-2 pr-10 border-2 border-gray-300 rounded focus:outline-none focus:border-red-500",
      placeholder: "Retapez votre mot de passe"
    }), React.createElement("button", {
      type: "button",
      onClick: () => setShowPassword(!showPassword),
      className: "absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700",
      title: showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"
    }, showPassword ? '🙈' : '👁️'))), React.createElement("button", {
      type: "submit",
      className: `w-full ${currentTheme.btnSuccess} py-3 rounded-lg font-bold transition`
    }, "S'inscrire")))));
  }
  if (view === 'list') {
    return React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6 relative`
    }, React.createElement("div", {
      className: "flex items-center justify-between mb-4"
    }, React.createElement("div", {
      className: "flex items-center gap-3"
    }, React.createElement("div", {
      className: "w-16 h-16 bg-blue-400 rounded-full border-4 border-white shadow-lg relative"
    }, React.createElement("div", {
      className: "absolute inset-2 bg-blue-300 rounded-full"
    }), React.createElement("div", {
      className: "absolute inset-3 bg-white rounded-full opacity-30"
    })), React.createElement("div", null, React.createElement("h1", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "BIRDEX"), React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, "Version Naturaliste"), user && React.createElement("p", {
      className: `${currentTheme.accent} text-xs flex items-center gap-1`
    }, React.createElement(User, {
      size: 12
    }), " ", user.username))), React.createElement("div", {
      className: "flex flex-col items-end gap-2"
    }, React.createElement("div", {
      className: "flex gap-2"
    }, React.createElement("div", {
      className: "w-3 h-3 bg-red-500 rounded-full"
    }), React.createElement("div", {
      className: "w-3 h-3 bg-yellow-400 rounded-full"
    }), React.createElement("div", {
      className: "w-3 h-3 bg-green-400 rounded-full"
    })), user && React.createElement("button", {
      onClick: handleLogout,
      className: `${currentTheme.text} text-xs ${currentTheme.textSecondary} transition flex items-center gap-1`,
      title: "Se d\xE9connecter"
    }, React.createElement(LogOut, {
      size: 14
    }), " D\xE9connexion"))), React.createElement("div", {
      className: "mb-4 flex gap-2 justify-center"
    }, Object.keys(themes).map(themeKey => React.createElement("button", {
      key: themeKey,
      onClick: () => updateTheme(themeKey),
      className: `px-3 py-1 rounded text-xs font-bold transition ${theme === themeKey ? 'bg-white bg-opacity-30 text-white' : 'bg-black bg-opacity-20 text-white opacity-60 hover:opacity-100'}`
    }, themes[themeKey].name))), React.createElement("div", {
      className: "bg-black bg-opacity-30 rounded-lg p-3 flex justify-around text-white"
    }, React.createElement("div", {
      className: "text-center"
    }, React.createElement("div", {
      className: "text-2xl font-bold"
    }, discoveredCount), React.createElement("div", {
      className: "text-xs opacity-80"
    }, "D\xE9couverts")), React.createElement("div", {
      className: "text-center"
    }, React.createElement("div", {
      className: "text-2xl font-bold"
    }, birds.length), React.createElement("div", {
      className: "text-xs opacity-80"
    }, "Total")), React.createElement("div", {
      className: "text-center"
    }, React.createElement("div", {
      className: "text-2xl font-bold"
    }, totalPhotos), React.createElement("div", {
      className: "text-xs opacity-80"
    }, "Photos")))), React.createElement("div", {
      className: `${currentTheme.bgNav} p-2 flex gap-2 relative`
    }, React.createElement("button", {
      onClick: () => setView('stats'),
      className: `flex-1 min-w-0 ${currentTheme.btnSecondary} py-2 px-2 rounded font-bold transition flex items-center justify-center gap-1 text-xs sm:text-sm`
    }, React.createElement("span", {
      className: "text-2xl"
    }, "\uD83D\uDCCA"), React.createElement("span", {
      className: "hidden sm:inline"
    }, "STATS")), React.createElement("button", {
      onClick: () => setView('gallery'),
      className: `flex-1 min-w-0 ${currentTheme.btnSecondary} py-2 px-2 rounded font-bold transition flex items-center justify-center gap-1 text-xs sm:text-sm`
    }, React.createElement("span", {
      className: "text-2xl"
    }, "\uD83D\uDDBC\uFE0F"), React.createElement("span", {
      className: "hidden sm:inline"
    }, "GALERIE")), React.createElement("button", {
      onClick: () => setView('map'),
      className: `flex-1 min-w-0 ${currentTheme.btnSecondary} py-2 px-2 rounded font-bold transition flex items-center justify-center gap-1 text-xs sm:text-sm`
    }, React.createElement("span", {
      className: "text-2xl"
    }, "\uD83D\uDDFA\uFE0F"), React.createElement("span", {
      className: "hidden sm:inline"
    }, "CARTE")), React.createElement("div", {
      className: "relative flex-shrink-0"
    }, React.createElement("button", {
      onClick: () => setShowDropdownMenu(!showDropdownMenu),
      className: `${currentTheme.btnSecondary} py-2 px-3 sm:px-4 rounded font-bold transition flex items-center justify-center text-lg`
    }, "\u2630"), showDropdownMenu && React.createElement("div", {
      className: `absolute right-0 top-12 ${theme === 'dark' ? 'bg-slate-700' : 'bg-white'} border-2 ${currentTheme.border} rounded-lg shadow-xl z-50 min-w-[150px]`
    }, React.createElement("a", {
      href: "/profiles",
      target: "_blank",
      rel: "noopener noreferrer",
      className: `block w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold border-b ${currentTheme.border}`
    }, "\uD83C\uDF0D Annuaire"), React.createElement("button", {
      onClick: () => {
        setView('share');
        setShowDropdownMenu(false);
      },
      className: `w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold border-b ${currentTheme.border}`
    }, "\uD83D\uDD17 Partager"), React.createElement("button", {
      onClick: () => {
        setView('settings');
        setShowDropdownMenu(false);
      },
      className: `w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold border-b ${currentTheme.border}`
    }, "\u2699\uFE0F Param\xE8tres"), user?.is_admin && React.createElement("button", {
      onClick: () => {
        setView('admin');
        setShowDropdownMenu(false);
      },
      className: `w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold rounded-b-lg`
    }, "\uD83D\uDC64 Admin")))), React.createElement("div", {
      className: `${currentTheme.card} p-4 border-4 ${currentTheme.border}`
    }, React.createElement("div", {
      className: "relative"
    }, React.createElement(Search, {
      className: "absolute left-3 top-3 text-gray-400",
      size: 20
    }), React.createElement("input", {
      type: "text",
      placeholder: "Rechercher un oiseau...",
      value: searchTerm,
      onChange: e => setSearchTerm(e.target.value),
      className: `w-full pl-10 pr-4 py-2 border-2 ${currentTheme.border} rounded-lg focus:outline-none focus:border-blue-500 ${theme === 'dark' ? 'bg-gray-700 text-white' : 'bg-white text-gray-900'}`
    }))), React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} max-h-[500px] overflow-y-auto`
    }, filteredBirds.map((bird, idx) => {
      const isDiscovered = discoveries[bird.number];
      const showRegionHeader = idx === 0 || bird.regionName !== filteredBirds[idx - 1].regionName;
      return React.createElement(React.Fragment, {
        key: bird.number
      }, showRegionHeader && React.createElement("div", {
        className: `sticky top-0 ${currentTheme.gradient} ${currentTheme.text} px-4 py-2 font-bold text-sm border-b-2 ${currentTheme.border} z-10`
      }, "\uD83C\uDF0D ", bird.regionName), React.createElement("div", {
        onClick: () => {
          setSelectedBird(bird);
          setView('detail');
        },
        className: `flex items-center p-4 border-b-2 ${currentTheme.border} cursor-pointer transition ${theme === 'dark' ? 'hover:bg-slate-700' : theme === 'white' ? 'hover:bg-blue-50' : 'hover:bg-red-50'} ${!isDiscovered ? 'opacity-50' : ''}`
      }, React.createElement("div", {
        className: `w-16 ${theme === 'dark' ? 'text-slate-400' : 'text-gray-500'} font-bold`
      }, "#", bird.number), React.createElement("div", {
        className: "flex-1"
      }, React.createElement("div", {
        className: `font-bold ${!isDiscovered ? 'text-gray-400' : theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
      }, bird.nom_francais), React.createElement("div", {
        className: `text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-gray-500'} italic`
      }, isDiscovered ? bird.nom_scientifique : '???')), isDiscovered && React.createElement("div", {
        className: "flex items-center gap-2 text-sm text-gray-600"
      }, React.createElement(Camera, {
        size: 16
      }), discoveries[bird.number].photos?.length || 0)));
    }))));
  }
  if (view === 'stats') {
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
    const countries = Object.keys(geoStats).sort();
    const regions = geoFilter.country && geoStats[geoFilter.country] ? Object.keys(geoStats[geoFilter.country].regions).sort() : [];
    return React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Statistiques")), React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`
    }, React.createElement("div", {
      className: `${currentTheme.gradient} rounded-lg p-6 ${currentTheme.text}`
    }, React.createElement("h3", {
      className: "text-lg font-bold mb-4"
    }, "Progression"), React.createElement("div", {
      className: "space-y-4"
    }, React.createElement("div", null, React.createElement("div", {
      className: "flex justify-between mb-2"
    }, React.createElement("span", null, "Oiseaux d\xE9couverts"), React.createElement("span", {
      className: "font-bold"
    }, discoveredCount, " / ", birds.length)), React.createElement("div", {
      className: "w-full bg-white bg-opacity-30 rounded-full h-4"
    }, React.createElement("div", {
      className: "bg-yellow-400 h-4 rounded-full transition-all",
      style: {
        width: `${discoveredCount / birds.length * 100}%`
      }
    }))), React.createElement("div", {
      className: "text-center text-3xl font-bold"
    }, Math.round(discoveredCount / birds.length * 100), "%"))), React.createElement("div", {
      className: "grid grid-cols-2 gap-4"
    }, React.createElement("div", {
      className: "bg-blue-100 rounded-lg p-4 text-center"
    }, React.createElement("div", {
      className: "text-3xl font-bold text-blue-600"
    }, totalPhotos), React.createElement("div", {
      className: "text-sm text-blue-800"
    }, "Photos prises")), React.createElement("div", {
      className: "bg-green-100 rounded-lg p-4 text-center"
    }, React.createElement("div", {
      className: "text-3xl font-bold text-green-600"
    }, discoveredCount), React.createElement("div", {
      className: "text-sm text-green-800"
    }, "Esp\xE8ces trouv\xE9es"))), React.createElement("div", {
      className: `${currentTheme.gradient} rounded-lg p-4`
    }, React.createElement("h4", {
      className: `font-bold mb-3 flex items-center gap-2 ${currentTheme.text}`
    }, "\uD83D\uDDFA\uFE0F Progression par r\xE9gion du monde"), React.createElement("div", {
      className: "space-y-2"
    }, ['France', 'Europe', 'Afrique', 'Asie', 'Proche-Orient', 'Amérique du Nord', 'Océanie'].map(regionName => {
      const regionBirds = birds.filter(b => b.regionName === regionName);
      const regionDiscovered = regionBirds.filter(b => discoveries[b.number]);
      const regionTotal = regionBirds.length;
      const regionPercentage = regionTotal > 0 ? Math.round(regionDiscovered.length / regionTotal * 100) : 0;
      if (regionTotal === 0) return null;
      return React.createElement("div", {
        key: regionName,
        className: "bg-white bg-opacity-20 p-3 rounded shadow"
      }, React.createElement("div", {
        className: "flex items-center justify-between mb-2"
      }, React.createElement("span", {
        className: "font-semibold text-white"
      }, regionName), React.createElement("span", {
        className: "text-sm font-bold text-white text-opacity-90"
      }, regionDiscovered.length, " / ", regionTotal)), React.createElement("div", {
        className: "w-full bg-white bg-opacity-30 rounded-full h-3"
      }, React.createElement("div", {
        className: "bg-yellow-300 h-3 rounded-full transition-all",
        style: {
          width: `${regionPercentage}%`
        }
      })), React.createElement("div", {
        className: "text-xs text-white text-opacity-80 mt-1 text-right"
      }, regionPercentage, "% compl\xE9t\xE9"));
    }))), totalPhotosByGeo > 0 && React.createElement("div", {
      className: "bg-purple-50 dark:bg-purple-900 rounded-lg p-4"
    }, React.createElement("h4", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83C\uDF0D Statistiques g\xE9ographiques"), geoDisplayMode === 'all' && React.createElement("div", {
      className: "space-y-2"
    }, countries.map(country => React.createElement("div", {
      key: country,
      className: "bg-white dark:bg-purple-800 p-3 rounded shadow"
    }, React.createElement("div", {
      className: "flex items-center justify-between mb-1"
    }, React.createElement("span", {
      className: `font-semibold ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, country), React.createElement("span", {
      className: "text-sm text-gray-600 dark:text-gray-300"
    }, geoStats[country].count, " obs \u2022 ", geoStats[country].species.size, " esp.")), React.createElement("div", {
      className: "text-xs text-gray-500 dark:text-gray-400"
    }, Object.keys(geoStats[country].regions).length, " r\xE9gion(s)")))), geoDisplayMode === 'country' && geoFilter.country && React.createElement("div", {
      className: "space-y-2"
    }, React.createElement("div", {
      className: "bg-white dark:bg-purple-800 p-3 rounded shadow mb-3"
    }, React.createElement("div", {
      className: `font-bold text-lg ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, geoFilter.country), React.createElement("div", {
      className: "text-sm text-gray-600 dark:text-gray-300"
    }, geoStats[geoFilter.country].count, " observations \u2022 ", geoStats[geoFilter.country].species.size, " esp\xE8ces")), Object.entries(geoStats[geoFilter.country].regions).map(([region, data]) => React.createElement("div", {
      key: region,
      className: "bg-white dark:bg-purple-800 p-2 rounded shadow"
    }, React.createElement("div", {
      className: "flex items-center justify-between"
    }, React.createElement("span", {
      className: `font-semibold text-sm ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, region), React.createElement("span", {
      className: "text-xs text-gray-600 dark:text-gray-300"
    }, data.count, " obs \u2022 ", data.species.size, " esp."))))), geoDisplayMode === 'region' && geoFilter.country && geoFilter.region && React.createElement("div", {
      className: "bg-white dark:bg-purple-800 p-3 rounded shadow"
    }, React.createElement("div", {
      className: "font-bold"
    }, geoFilter.region, ", ", geoFilter.country), React.createElement("div", {
      className: "text-sm text-gray-600 dark:text-gray-300 mt-1"
    }, geoStats[geoFilter.country].regions[geoFilter.region].count, " observations"), React.createElement("div", {
      className: "text-sm text-gray-600 dark:text-gray-300"
    }, geoStats[geoFilter.country].regions[geoFilter.region].species.size, " esp\xE8ces diff\xE9rentes"))), React.createElement("div", {
      className: `${currentTheme.gradient} rounded-lg p-4`
    }, React.createElement("h4", {
      className: `font-bold mb-3 ${currentTheme.text}`
    }, "Derni\xE8res d\xE9couvertes"), React.createElement("div", {
      className: "space-y-2"
    }, Object.entries(discoveries).slice(-5).reverse().map(([number, data]) => {
      const bird = birds.find(b => b.number === number);
      const lastPhoto = data.photos?.[data.photos.length - 1];
      return React.createElement("div", {
        key: number,
        className: "flex items-center gap-3 bg-white bg-opacity-20 p-2 rounded"
      }, React.createElement("div", {
        className: "text-sm text-white text-opacity-80"
      }, "#", number), React.createElement("div", {
        className: "flex-1"
      }, React.createElement("div", {
        className: "font-semibold text-sm text-white"
      }, bird?.nom_francais), React.createElement("div", {
        className: "text-xs text-white text-opacity-70"
      }, lastPhoto?.date, lastPhoto?.country && ` • ${lastPhoto.region}, ${lastPhoto.country}`)));
    }))))));
  }
  if (view === 'gallery') {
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
    if (geoFilter.country) {
      allPhotos = allPhotos.filter(item => item.photo.country === geoFilter.country);
    }
    if (geoFilter.region) {
      allPhotos = allPhotos.filter(item => item.photo.region === geoFilter.region);
    }
    allPhotos.sort((a, b) => new Date(b.photo.date) - new Date(a.photo.date));
    const totalPages = Math.ceil(allPhotos.length / PHOTOS_PER_PAGE);
    const startIndex = (galleryPage - 1) * PHOTOS_PER_PAGE;
    const endIndex = startIndex + PHOTOS_PER_PAGE;
    const paginatedPhotos = allPhotos.slice(startIndex, endIndex);
    const allCountries = [...new Set(Object.values(discoveries).flatMap(d => d.photos?.filter(p => p.country).map(p => p.country) || []))].sort();
    const allRegions = geoFilter.country ? [...new Set(Object.values(discoveries).flatMap(d => d.photos?.filter(p => p.country === geoFilter.country && p.region).map(p => p.region) || []))].sort() : [];
    return React.createElement(React.Fragment, null, React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, React.createElement("div", {
      className: "max-w-4xl mx-auto"
    }, React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Galerie Photos"), React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, allPhotos.length, " photo(s) ", geoFilter.country ? `(filtrée${geoFilter.region ? ' par région' : ' par pays'})` : 'au total')), React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6`
    }, allCountries.length > 0 && React.createElement("div", {
      className: "bg-blue-50 dark:bg-blue-900 rounded-lg p-4 mb-6"
    }, React.createElement("h4", {
      className: "font-bold mb-3 text-gray-800 dark:text-white"
    }, "\uD83C\uDF0D Filtrer par localisation"), React.createElement("div", {
      className: "grid grid-cols-1 md:grid-cols-2 gap-3"
    }, React.createElement("select", {
      value: geoFilter.country,
      onChange: e => setGeoFilter({
        country: e.target.value,
        region: ''
      }),
      className: "w-full p-2 border-2 border-blue-300 rounded"
    }, React.createElement("option", {
      value: ""
    }, "Tous les pays"), allCountries.map(country => React.createElement("option", {
      key: country,
      value: country
    }, country))), geoFilter.country && allRegions.length > 0 && React.createElement("select", {
      value: geoFilter.region,
      onChange: e => setGeoFilter({
        ...geoFilter,
        region: e.target.value
      }),
      className: "w-full p-2 border-2 border-blue-300 rounded"
    }, React.createElement("option", {
      value: ""
    }, "Toutes les r\xE9gions"), allRegions.map(region => React.createElement("option", {
      key: region,
      value: region
    }, region)))), (geoFilter.country || geoFilter.region) && React.createElement("button", {
      onClick: () => setGeoFilter({
        country: '',
        region: ''
      }),
      className: `mt-3 ${currentTheme.btnSecondary} py-2 px-4 rounded font-bold text-sm`
    }, "\u2715 R\xE9initialiser les filtres")), allPhotos.length === 0 ? React.createElement("div", {
      className: "text-center py-12"
    }, React.createElement(Camera, {
      size: 48,
      className: "mx-auto mb-4 text-gray-400"
    }), React.createElement("p", {
      className: "text-gray-500"
    }, "Aucune photo pour le moment."), React.createElement("p", {
      className: "text-sm text-gray-400 mt-2"
    }, "Commencez \xE0 capturer des oiseaux pour remplir votre galerie !")) : React.createElement(React.Fragment, null, React.createElement("div", {
      className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
    }, paginatedPhotos.map((item, idx) => React.createElement("div", {
      key: `${item.birdNumber}-${item.photoIdx}`,
      className: "bg-gray-100 rounded-lg overflow-hidden hover:shadow-xl transition-shadow"
    }, React.createElement("div", {
      className: "relative cursor-pointer h-48"
    }, React.createElement(LazyImage, {
      src: item.photo.photo_url || item.photo.photo,
      alt: item.bird.nom_francais,
      className: "w-full h-48",
      onClick: () => setImageViewer({
        src: item.photo.photo_url || item.photo.photo,
        title: `${item.bird.nom_francais} - ${item.photo.date}`
      })
    }), React.createElement("div", {
      className: "absolute top-2 left-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded text-xs font-bold"
    }, "#", item.bird.number), item.photo.sex && React.createElement("div", {
      className: `absolute top-2 right-2 px-2 py-1 rounded text-xs font-bold ${item.photo.sex === 'male' ? 'bg-blue-500 text-white' : item.photo.sex === 'female' ? 'bg-pink-500 text-white' : 'bg-gray-500 text-white'}`
    }, item.photo.sex === 'male' ? '♂' : item.photo.sex === 'female' ? '♀' : '?')), React.createElement("div", {
      className: "p-3 cursor-pointer hover:bg-gray-200 transition",
      onClick: () => {
        setSelectedBird(item.bird);
        setView('detail');
      }
    }, React.createElement("div", {
      className: "font-bold text-sm mb-1"
    }, item.bird.nom_francais), React.createElement("div", {
      className: "text-xs text-gray-500 italic mb-2"
    }, item.bird.nom_scientifique), React.createElement("div", {
      className: "flex items-center justify-between text-xs text-gray-600"
    }, React.createElement("span", null, item.photo.date), item.photo.coordinates && React.createElement("span", {
      className: "flex items-center gap-1"
    }, React.createElement(MapPin, {
      size: 10
    }), "GPS")), item.photo.country && React.createElement("div", {
      className: "text-xs text-gray-500 mt-1 truncate"
    }, "\uD83C\uDF0D ", item.photo.region, ", ", item.photo.country), item.photo.location && React.createElement("div", {
      className: "text-xs text-gray-500 mt-1 truncate"
    }, "\uD83D\uDCCD ", item.photo.location), item.photo.note && React.createElement("div", {
      className: "text-xs text-gray-700 bg-yellow-50 p-2 rounded border border-yellow-200 mt-2 line-clamp-2"
    }, item.photo.note))))), totalPages > 1 && React.createElement("div", {
      className: "mt-8 flex justify-center items-center gap-2 flex-wrap"
    }, React.createElement("button", {
      onClick: () => setGalleryPage(Math.max(1, galleryPage - 1)),
      disabled: galleryPage === 1,
      className: `px-4 py-2 rounded font-bold ${galleryPage === 1 ? 'bg-gray-300 text-gray-500 cursor-not-allowed' : currentTheme.btnPrimary + ' hover:opacity-80'}`
    }, "\u2190 Pr\xE9c\xE9dent"), React.createElement("div", {
      className: "flex gap-1"
    }, Array.from({
      length: totalPages
    }, (_, i) => i + 1).map(page => {
      if (totalPages <= 7 || page === 1 || page === totalPages || page >= galleryPage - 2 && page <= galleryPage + 2) {
        return React.createElement("button", {
          key: page,
          onClick: () => setGalleryPage(page),
          className: `w-10 h-10 rounded font-bold ${page === galleryPage ? currentTheme.btnPrimary : 'bg-gray-200 hover:bg-gray-300'}`
        }, page);
      } else if (page === galleryPage - 3 || page === galleryPage + 3) {
        return React.createElement("span", {
          key: page,
          className: "px-2"
        }, "...");
      }
      return null;
    })), React.createElement("button", {
      onClick: () => setGalleryPage(Math.min(totalPages, galleryPage + 1)),
      disabled: galleryPage === totalPages,
      className: `px-4 py-2 rounded font-bold ${galleryPage === totalPages ? 'bg-gray-300 text-gray-500 cursor-not-allowed' : currentTheme.btnPrimary + ' hover:opacity-80'}`
    }, "Suivant \u2192"), React.createElement("div", {
      className: "w-full text-center mt-2 text-sm text-gray-600"
    }, "Page ", galleryPage, " sur ", totalPages, " (", allPhotos.length, " photo", allPhotos.length > 1 ? 's' : '', " au total)")))))), imageViewer && React.createElement("div", {
      className: "fixed inset-0 bg-black bg-opacity-95 flex items-center justify-center z-50 p-4",
      onClick: () => setImageViewer(null)
    }, React.createElement("div", {
      className: "relative max-w-7xl max-h-full",
      onClick: e => e.stopPropagation()
    }, React.createElement("button", {
      onClick: () => setImageViewer(null),
      className: "absolute -top-12 right-0 text-white text-3xl hover:text-gray-300 font-bold"
    }, "\u2715"), React.createElement("img", {
      src: imageViewer.src,
      alt: imageViewer.title,
      className: "max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
    }), React.createElement("div", {
      className: "text-white text-center mt-4 text-xl font-bold"
    }, imageViewer.title))));
  }
  if (view === 'detail' && selectedBird) {
    const isDiscovered = discoveries[selectedBird.number];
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
    return React.createElement(React.Fragment, null, React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, React.createElement("div", {
      className: "max-w-7xl mx-auto"
    }, React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, React.createElement("button", {
      onClick: () => {
        setSelectedBird(null);
        setView('list');
      },
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, React.createElement(ChevronLeft, {
      size: 24
    }), "Retour")), React.createElement("div", {
      className: `grid grid-cols-1 lg:grid-cols-2 gap-0 ${currentTheme.card} border-4 ${currentTheme.border}`
    }, React.createElement("div", {
      className: `${currentTheme.card} lg:border-r-4 ${currentTheme.border}`
    }, React.createElement("div", {
      className: `${currentTheme.gradient} ${currentTheme.text} p-6`
    }, React.createElement("div", {
      className: "flex items-center justify-between"
    }, React.createElement("div", null, React.createElement("div", {
      className: "text-sm opacity-80"
    }, "#", selectedBird.number), React.createElement("h2", {
      className: "text-2xl font-bold"
    }, selectedBird.nom_francais), React.createElement("p", {
      className: "text-sm italic opacity-90"
    }, isDiscovered ? selectedBird.nom_scientifique : '???')), React.createElement("div", {
      className: `px-4 py-2 rounded-full font-bold ${isDiscovered ? 'bg-green-400' : 'bg-gray-400'}`
    }, isDiscovered ? 'DÉCOUVERT' : 'NON VU'))), isDiscovered ? React.createElement(React.Fragment, null, React.createElement("div", {
      className: "p-6 space-y-4"
    }, React.createElement("div", {
      className: "bg-yellow-50 rounded-lg p-4 border-2 border-yellow-200"
    }, React.createElement("h3", {
      className: "font-bold mb-2"
    }, "Ma description"), React.createElement("textarea", {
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
    })), React.createElement("div", {
      className: "bg-blue-50 rounded-lg p-4"
    }, React.createElement("h3", {
      className: "font-bold mb-2"
    }, "Informations"), React.createElement("div", {
      className: "space-y-2 text-sm"
    }, React.createElement("div", {
      className: "flex justify-between"
    }, React.createElement("span", {
      className: "text-gray-600"
    }, "R\xE9gion:"), React.createElement("span", {
      className: "font-semibold"
    }, "Europe / France")), React.createElement("div", {
      className: "flex justify-between"
    }, React.createElement("span", {
      className: "text-gray-600"
    }, "Taille:"), React.createElement("span", {
      className: "font-semibold"
    }, "Variable selon l'esp\xE8ce")), React.createElement("div", {
      className: "flex justify-between"
    }, React.createElement("span", {
      className: "text-gray-600"
    }, "Photos:"), React.createElement("span", {
      className: "font-semibold"
    }, discoveries[selectedBird.number].photos?.length || 0)))), React.createElement("div", null, React.createElement("h3", {
      className: `font-bold mb-3 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Mes observations"), React.createElement("div", {
      className: "grid grid-cols-1 gap-3"
    }, discoveries[selectedBird.number].photos?.map((photo, idx) => React.createElement("div", {
      key: idx,
      className: "bg-gray-100 rounded-lg overflow-hidden"
    }, React.createElement("img", {
      src: photo.photo_url || photo.photo,
      alt: `Observation ${idx + 1}`,
      className: "w-full h-48 object-cover cursor-pointer hover:opacity-90 transition",
      onClick: () => setImageViewer({
        src: photo.photo_url || photo.photo,
        title: `${selectedBird.nom_francais} - ${photo.date}`
      })
    }), React.createElement("div", {
      className: "p-3 space-y-1"
    }, React.createElement("div", {
      className: "flex items-center justify-between"
    }, React.createElement("div", {
      className: "font-semibold text-sm"
    }, photo.date), photo.sex && React.createElement("div", {
      className: `px-2 py-1 rounded text-xs font-bold ${photo.sex === 'male' ? 'bg-blue-100 text-blue-700' : photo.sex === 'female' ? 'bg-pink-100 text-pink-700' : 'bg-gray-200 text-gray-700'}`
    }, photo.sex === 'male' ? '♂ Mâle' : photo.sex === 'female' ? '♀ Femelle' : '?')), photo.location && React.createElement("div", {
      className: "text-gray-600 flex items-center gap-1 text-xs"
    }, React.createElement(MapPin, {
      size: 12
    }), photo.location), photo.note && React.createElement("div", {
      className: "text-gray-700 text-xs bg-yellow-50 p-2 rounded border border-yellow-200 mt-2"
    }, React.createElement("span", {
      className: "font-semibold"
    }, "Note:"), " ", photo.note), React.createElement("button", {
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
    }, "\u270F\uFE0F Modifier cette observation"), React.createElement("button", {
      onClick: () => {
        setActiveStory({
          photo,
          bird: selectedBird
        });
        setStoryTemplate('classic');
      },
      className: "w-full mt-2 bg-gradient-to-r from-purple-500 to-pink-500 text-white py-2 px-3 rounded text-xs font-bold hover:from-purple-600 hover:to-pink-600 transition flex items-center justify-center gap-1"
    }, "\uD83D\uDCF1 Story Instagram"))))))), React.createElement("div", {
      className: `p-4 border-t-2 ${currentTheme.border}`
    }, React.createElement("button", {
      onClick: () => setView('capture'),
      className: `w-full ${currentTheme.btnSuccess} py-3 rounded-lg font-bold transition flex items-center justify-center gap-2`
    }, React.createElement(Camera, {
      size: 20
    }), "Nouvelle observation"))) : React.createElement("div", {
      className: "p-12 text-center"
    }, React.createElement("div", {
      className: "text-6xl mb-4"
    }, "\u2753"), React.createElement("p", {
      className: "text-gray-500"
    }, "Cet oiseau n'a pas encore \xE9t\xE9 d\xE9couvert.", React.createElement("br", null), "Capturez-le pour d\xE9bloquer ses informations !"), React.createElement("button", {
      onClick: () => setView('capture'),
      className: `mt-6 ${currentTheme.btnPrimary} py-3 px-6 rounded-lg font-bold transition`
    }, "Premi\xE8re capture"))), React.createElement("div", {
      className: currentTheme.card
    }, React.createElement("div", {
      className: `${currentTheme.gradient} ${currentTheme.text} p-4`
    }, React.createElement("h3", {
      className: "text-lg font-bold flex items-center gap-2"
    }, React.createElement(MapIcon, {
      size: 20
    }), " Carte des observations"), React.createElement("p", {
      className: `text-sm ${currentTheme.textSecondary}`
    }, birdObservations.length, " observation(s) g\xE9olocalis\xE9e(s)")), birdObservations.length > 0 ? React.createElement("div", {
      style: {
        height: '600px',
        width: '100%',
        overflow: 'hidden'
      }
    }, React.createElement(LeafletMap, {
      observations: birdObservations,
      onMarkerClick: obs => {
        console.log('Marker clicked:', obs);
      }
    })) : React.createElement("div", {
      className: "p-12 text-center",
      style: {
        minHeight: '600px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center'
      }
    }, React.createElement(MapPin, {
      size: 48,
      className: "mb-4 text-gray-400"
    }), React.createElement("p", {
      className: "text-gray-500"
    }, "Aucune observation g\xE9olocalis\xE9e pour cet oiseau."), React.createElement("p", {
      className: "text-sm text-gray-400 mt-2"
    }, "Utilisez le bouton GPS lors de vos captures !")))))), imageViewer && React.createElement("div", {
      className: "fixed inset-0 bg-black bg-opacity-95 flex items-center justify-center z-50 p-4",
      onClick: () => setImageViewer(null)
    }, React.createElement("div", {
      className: "relative max-w-7xl max-h-full",
      onClick: e => e.stopPropagation()
    }, React.createElement("button", {
      onClick: () => setImageViewer(null),
      className: "absolute -top-12 right-0 text-white text-3xl hover:text-gray-300 font-bold"
    }, "\u2715"), React.createElement("img", {
      src: imageViewer.src,
      alt: imageViewer.title,
      className: "max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
    }), React.createElement("div", {
      className: "text-white text-center mt-4 text-xl font-bold"
    }, imageViewer.title))), React.createElement(StoryModal, null));
  }
  if (view === 'capture' && selectedBird) {
    return React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, React.createElement("button", {
      onClick: () => setView('detail'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Nouvelle observation"), React.createElement("p", {
      className: currentTheme.textSecondary
    }, selectedBird.nom_francais)), React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-4`
    }, React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Photo *"), React.createElement("div", {
      className: "border-2 border-dashed border-gray-300 rounded-lg p-8 text-center"
    }, captureData.photoPreview ? React.createElement("div", {
      className: "relative"
    }, React.createElement("img", {
      src: captureData.photoPreview,
      alt: "Preview",
      className: "max-h-64 mx-auto rounded"
    }), React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        photo: null,
        photoPreview: null
      }),
      className: "absolute top-2 right-2 bg-red-500 text-white p-2 rounded-full hover:bg-red-600"
    }, React.createElement(X, {
      size: 20
    }))) : React.createElement("label", {
      className: "cursor-pointer"
    }, React.createElement(Camera, {
      size: 48,
      className: `mx-auto mb-2 ${theme === 'dark' ? 'text-slate-400' : 'text-gray-400'}`
    }), React.createElement("div", {
      className: theme === 'dark' ? 'text-slate-300' : 'text-gray-600'
    }, "Cliquez pour ajouter une photo"), React.createElement("input", {
      type: "file",
      accept: "image/*",
      onChange: handlePhotoUpload,
      className: "hidden"
    })))), React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Date *"), React.createElement("input", {
      type: "date",
      value: captureData.date,
      onChange: e => setCaptureData({
        ...captureData,
        date: e.target.value
      }),
      className: `w-full p-2 border-2 rounded ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100' : 'bg-white border-gray-300 text-gray-900'}`
    })), React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Lieu"), React.createElement("div", {
      className: "flex gap-2 mb-2"
    }, React.createElement("input", {
      type: "text",
      value: captureData.location,
      onChange: e => setCaptureData({
        ...captureData,
        location: e.target.value
      }),
      placeholder: "Ex: For\xEAt de Fontainebleau",
      className: `flex-1 p-2 border-2 rounded ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100 placeholder-slate-400' : 'bg-white border-gray-300 text-gray-900'}`
    }), React.createElement("button", {
      onClick: getLocation,
      className: "bg-blue-500 text-white px-4 rounded hover:bg-blue-600 transition",
      title: "Utiliser ma position GPS"
    }, React.createElement(MapPin, {
      size: 20
    }))), React.createElement("button", {
      onClick: () => setShowMapPicker(true),
      className: "w-full bg-green-500 text-white py-2 px-4 rounded hover:bg-green-600 transition flex items-center justify-center gap-2"
    }, React.createElement(MapIcon, {
      size: 18
    }), "S\xE9lectionner sur la carte"), captureData.coordinates && React.createElement("div", {
      className: "text-xs text-gray-500 mt-2 bg-green-50 p-2 rounded border border-green-200"
    }, React.createElement("span", {
      className: "font-semibold"
    }, "\uD83D\uDCCD Position enregistr\xE9e:"), " ", captureData.coordinates.lat.toFixed(6), ", ", captureData.coordinates.lng.toFixed(6))), showMapPicker && React.createElement(MapPicker, {
      initialCoords: captureData.coordinates,
      onLocationSelect: coords => {
        setCaptureData({
          ...captureData,
          coordinates: coords
        });
      },
      onClose: () => setShowMapPicker(false)
    }), React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Sexe"), React.createElement("div", {
      className: "flex gap-2"
    }, React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: 'male'
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === 'male' ? 'bg-blue-500 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "\u2642 M\xE2le"), React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: 'female'
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === 'female' ? 'bg-pink-500 text-white border-pink-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "\u2640 Femelle"), React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: ''
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === '' ? 'bg-gray-500 text-white border-gray-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "? Inconnu"))), React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Note / Observation"), React.createElement("textarea", {
      value: captureData.note,
      onChange: e => setCaptureData({
        ...captureData,
        note: e.target.value
      }),
      placeholder: "Ajoutez des observations sur cette photo (comportement, particularit\xE9s...)",
      className: `w-full p-2 border-2 rounded resize-none focus:outline-none ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100 placeholder-slate-400 focus:border-indigo-500' : 'bg-white border-gray-300 text-gray-900 focus:border-red-500'}`,
      rows: "3"
    })), React.createElement("div", {
      className: "flex gap-2 pt-4"
    }, React.createElement("button", {
      onClick: () => setView('detail'),
      className: `flex-1 ${currentTheme.btnSecondary} py-3 rounded-lg font-bold transition`
    }, "Annuler"), React.createElement("button", {
      onClick: handleCapture,
      disabled: !captureData.photoPreview,
      className: `flex-1 ${currentTheme.btnSuccess} py-3 rounded-lg font-bold transition disabled:bg-gray-300 disabled:cursor-not-allowed`
    }, "Enregistrer")))));
  }
  if (view === 'edit' && selectedBird && editPhotoIndex !== null) {
    return React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, React.createElement("button", {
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
    }, React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Modifier l'observation"), React.createElement("p", {
      className: currentTheme.textSecondary
    }, selectedBird.nom_francais)), React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-4`
    }, React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Photo *"), React.createElement("div", {
      className: "border-2 border-dashed border-gray-300 rounded-lg p-8 text-center"
    }, captureData.photoPreview ? React.createElement("div", {
      className: "relative"
    }, React.createElement("img", {
      src: captureData.photoPreview,
      alt: "Preview",
      className: "max-h-64 mx-auto rounded"
    }), React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        photo: null,
        photoPreview: null
      }),
      className: "absolute top-2 right-2 bg-red-500 text-white p-2 rounded-full hover:bg-red-600"
    }, React.createElement(X, {
      size: 20
    }))) : React.createElement("label", {
      className: "cursor-pointer"
    }, React.createElement(Camera, {
      size: 48,
      className: "mx-auto mb-2 text-gray-400"
    }), React.createElement("div", {
      className: "text-gray-600"
    }, "Cliquez pour changer la photo"), React.createElement("input", {
      type: "file",
      accept: "image/*",
      onChange: handlePhotoUpload,
      className: "hidden"
    })))), React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Date *"), React.createElement("input", {
      type: "date",
      value: captureData.date,
      onChange: e => setCaptureData({
        ...captureData,
        date: e.target.value
      }),
      className: `w-full p-2 border-2 rounded ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100' : 'bg-white border-gray-300 text-gray-900'}`
    })), React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Lieu"), React.createElement("div", {
      className: "flex gap-2 mb-2"
    }, React.createElement("input", {
      type: "text",
      value: captureData.location,
      onChange: e => setCaptureData({
        ...captureData,
        location: e.target.value
      }),
      placeholder: "Ex: For\xEAt de Fontainebleau",
      className: `flex-1 p-2 border-2 rounded ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100 placeholder-slate-400' : 'bg-white border-gray-300 text-gray-900'}`
    }), React.createElement("button", {
      onClick: getLocation,
      className: "bg-blue-500 text-white px-4 rounded hover:bg-blue-600 transition",
      title: "Utiliser ma position GPS"
    }, React.createElement(MapPin, {
      size: 20
    }))), React.createElement("button", {
      onClick: () => setShowMapPicker(true),
      className: "w-full bg-green-500 text-white py-2 px-4 rounded hover:bg-green-600 transition flex items-center justify-center gap-2"
    }, React.createElement(MapIcon, {
      size: 18
    }), "S\xE9lectionner sur la carte"), captureData.coordinates && React.createElement("div", {
      className: "text-xs text-gray-500 mt-2 bg-green-50 p-2 rounded border border-green-200"
    }, React.createElement("span", {
      className: "font-semibold"
    }, "\uD83D\uDCCD Position enregistr\xE9e:"), " ", captureData.coordinates.lat.toFixed(6), ", ", captureData.coordinates.lng.toFixed(6))), showMapPicker && React.createElement(MapPicker, {
      initialCoords: captureData.coordinates,
      onLocationSelect: coords => {
        setCaptureData({
          ...captureData,
          coordinates: coords
        });
      },
      onClose: () => setShowMapPicker(false)
    }), React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Sexe"), React.createElement("div", {
      className: "flex gap-2"
    }, React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: 'male'
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === 'male' ? 'bg-blue-500 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "\u2642 M\xE2le"), React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: 'female'
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === 'female' ? 'bg-pink-500 text-white border-pink-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "\u2640 Femelle"), React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: ''
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === '' ? 'bg-gray-500 text-white border-gray-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "? Inconnu"))), React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Note / Observation"), React.createElement("textarea", {
      value: captureData.note,
      onChange: e => setCaptureData({
        ...captureData,
        note: e.target.value
      }),
      placeholder: "Ajoutez des observations sur cette photo (comportement, particularit\xE9s...)",
      className: `w-full p-2 border-2 rounded resize-none focus:outline-none ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100 placeholder-slate-400 focus:border-indigo-500' : 'bg-white border-gray-300 text-gray-900 focus:border-red-500'}`,
      rows: "3"
    })), React.createElement("div", {
      className: "space-y-2 pt-4"
    }, React.createElement("div", {
      className: "flex gap-2"
    }, React.createElement("button", {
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
    }, "Annuler"), React.createElement("button", {
      onClick: handleEditSave,
      disabled: !captureData.photoPreview,
      className: `flex-1 ${currentTheme.btnSuccess} py-3 rounded-lg font-bold transition disabled:bg-gray-300 disabled:cursor-not-allowed`
    }, "\uD83D\uDCBE Enregistrer")), React.createElement("button", {
      onClick: handleDeletePhoto,
      className: `w-full ${currentTheme.btnDanger} py-3 rounded-lg font-bold transition`
    }, "\uD83D\uDDD1\uFE0F Supprimer cette observation")))));
  }
  if (view === 'map') {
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
    return React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Minimap des Observations"), React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, allObservations.length, " observation(s) g\xE9olocalis\xE9e(s)")), React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border}`
    }, allObservations.length === 0 ? React.createElement("div", {
      className: "text-center py-12"
    }, React.createElement(MapPin, {
      size: 48,
      className: "mx-auto mb-4 text-gray-400"
    }), React.createElement("p", {
      className: "text-gray-500"
    }, "Aucune observation g\xE9olocalis\xE9e pour le moment."), React.createElement("p", {
      className: "text-sm text-gray-400 mt-2"
    }, "Utilisez le bouton GPS lors de vos captures pour les voir appara\xEEtre ici !")) : React.createElement("div", {
      className: "space-y-4"
    }, React.createElement("div", {
      style: {
        height: '500px'
      }
    }, React.createElement(LeafletMap, {
      observations: allObservations,
      onMarkerClick: obs => {
        setSelectedBird(obs.bird);
        setView('detail');
      }
    })), React.createElement("div", {
      className: "p-6"
    }, React.createElement("h3", {
      className: `font-bold mb-3 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Liste des observations"), React.createElement("div", {
      className: "space-y-2 max-h-64 overflow-y-auto"
    }, allObservations.map((obs, idx) => React.createElement("div", {
      key: idx,
      onClick: () => {
        setSelectedBird(obs.bird);
        setView('detail');
      },
      className: "flex items-center gap-3 bg-gray-50 p-3 rounded-lg cursor-pointer hover:bg-blue-50 transition"
    }, React.createElement(MapPin, {
      size: 20,
      className: "text-red-500"
    }), React.createElement("div", {
      className: "flex-1"
    }, React.createElement("div", {
      className: "font-semibold text-sm"
    }, obs.bird.nom_francais), React.createElement("div", {
      className: "text-xs text-gray-500"
    }, obs.photo.date, " - ", obs.photo.location || 'Localisation inconnue'), React.createElement("div", {
      className: "text-xs text-gray-400"
    }, "\uD83D\uDCCD ", obs.photo.coordinates.lat.toFixed(4), ", ", obs.photo.coordinates.lng.toFixed(4)))))))))));
  }
  if (view === 'share') {
    const regenerateToken = async () => {
      if (!confirm('Voulez-vous vraiment régénérer votre lien de partage ? L\'ancien lien ne fonctionnera plus.')) return;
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
        alert('Lien copié dans le presse-papier !');
      });
    };
    const shareUrl = shareToken ? `${window.location.origin}/share/${shareToken}` : '';
    return React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Partager mon profil"), React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, "Partagez vos d\xE9couvertes avec vos amis")), React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`
    }, React.createElement("div", {
      className: "bg-blue-50 dark:bg-blue-900 p-4 rounded-lg border-2 border-blue-200 dark:border-blue-700"
    }, React.createElement("h3", {
      className: "font-bold mb-2 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDD12 Partage s\xE9curis\xE9"), React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300"
    }, "Votre lien de partage est unique et s\xE9curis\xE9. Les personnes qui visitent votre profil pourront voir vos d\xE9couvertes en ", React.createElement("strong", null, "lecture seule"), ".")), React.createElement("div", {
      className: "bg-green-50 dark:bg-green-900 p-4 rounded-lg border-2 border-green-200 dark:border-green-700"
    }, React.createElement("h3", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\u2699\uFE0F Options d'affichage"), React.createElement("label", {
      className: "flex items-center gap-3 cursor-pointer"
    }, React.createElement("input", {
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
          setShowMap(!newValue);
        }
      },
      className: "w-5 h-5 accent-green-600"
    }), React.createElement("span", {
      className: "text-sm text-gray-700 dark:text-gray-300"
    }, React.createElement("strong", null, "Afficher la carte \uD83D\uDDFA\uFE0F"), " sur mon profil public", React.createElement("p", {
      className: "text-xs opacity-75 mt-1"
    }, "La carte affiche toutes vos photos avec coordonn\xE9es GPS")))), shareToken && React.createElement(React.Fragment, null, React.createElement("div", null, React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Votre lien de partage"), React.createElement("div", {
      className: "flex gap-2"
    }, React.createElement("input", {
      type: "text",
      value: shareUrl,
      readOnly: true,
      className: `flex-1 p-2 border-2 rounded font-mono text-sm ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-white' : 'bg-gray-50 border-gray-300 text-gray-900'}`
    }), React.createElement("button", {
      onClick: copyToClipboard,
      className: `${currentTheme.btnPrimary} px-4 rounded font-bold`
    }, "\uD83D\uDCCB Copier"))), React.createElement("div", {
      className: "flex gap-2"
    }, React.createElement("button", {
      onClick: regenerateToken,
      className: `flex-1 ${currentTheme.btnDanger} py-3 rounded-lg font-bold`
    }, "\uD83D\uDD04 R\xE9g\xE9n\xE9rer le lien"), React.createElement("a", {
      href: shareUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      className: `flex-1 ${currentTheme.btnSuccess} py-3 rounded-lg font-bold text-center`
    }, "\uD83D\uDC41\uFE0F Pr\xE9visualiser"))), React.createElement("div", {
      className: "bg-yellow-50 dark:bg-yellow-900 p-4 rounded-lg border-2 border-yellow-200 dark:border-yellow-700"
    }, React.createElement("h3", {
      className: "font-bold mb-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDCA1 Astuce"), React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300"
    }, "Si vous souhaitez r\xE9voquer l'acc\xE8s \xE0 votre profil, r\xE9g\xE9n\xE9rez simplement votre lien de partage. L'ancien lien cessera de fonctionner imm\xE9diatement.")))));
  }
  if (view === 'settings') {
    return React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "\u2699\uFE0F Param\xE8tres"), React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, "Personnalisez votre exp\xE9rience")), React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`
    }, React.createElement("div", {
      className: "bg-blue-50 dark:bg-blue-900 rounded-lg p-4"
    }, React.createElement("h3", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83C\uDFA8 Th\xE8me d'affichage"), React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300 mb-3"
    }, "Choisissez le th\xE8me visuel de l'application"), React.createElement("div", {
      className: "grid grid-cols-3 gap-2"
    }, Object.entries(themes).map(([key, themeObj]) => React.createElement("button", {
      key: key,
      onClick: () => updateTheme(key),
      className: `py-3 px-4 rounded-lg font-bold transition ${theme === key ? 'ring-4 ring-blue-500 scale-105' : 'hover:scale-105'}`,
      style: {
        background: key === 'pokemon' ? '#dc2626' : key === 'dark' ? '#334155' : '#f5e6d3'
      }
    }, React.createElement("div", {
      className: key === 'white' ? 'text-amber-800' : 'text-white'
    }, themeObj.name))))), React.createElement("div", {
      className: "bg-purple-50 dark:bg-purple-900 rounded-lg p-4"
    }, React.createElement("h3", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDDBC\uFE0F Photo de profil"), React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300 mb-3"
    }, "Importez une image ou choisissez une de vos photos de d\xE9couverte comme photo de profil. Elle appara\xEEt sur votre profil public et dans l'annuaire."), React.createElement("div", {
      className: "flex items-center gap-4 mb-3"
    }, React.createElement("div", {
      className: "w-20 h-20 rounded-full overflow-hidden border-4 border-white shadow-lg bg-blue-400 flex items-center justify-center text-4xl flex-shrink-0"
    }, profilePhoto ? React.createElement("img", {
      src: profilePhoto,
      alt: "Photo de profil",
      className: "w-full h-full object-cover"
    }) : '🦅'), React.createElement("div", {
      className: "flex flex-col gap-2"
    }, React.createElement("label", {
      className: "cursor-pointer"
    }, React.createElement("span", {
      className: "bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-4 py-2 rounded-lg transition inline-block"
    }, "\uD83D\uDCE4 Importer une image"), React.createElement("input", {
      type: "file",
      accept: "image/*",
      className: "hidden",
      onChange: uploadProfilePhoto
    })), React.createElement("button", {
      onClick: () => setShowProfilePhotoPicker(!showProfilePhotoPicker),
      className: "bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm px-4 py-2 rounded-lg transition"
    }, profilePhoto ? '📷 Changer (mes photos)' : '📷 Choisir parmi mes photos'), profilePhoto && React.createElement("button", {
      onClick: clearProfilePhoto,
      className: "bg-red-500 hover:bg-red-600 text-white font-bold text-sm px-4 py-2 rounded-lg transition"
    }, "\uD83D\uDDD1\uFE0F Retirer"))), showProfilePhotoPicker && React.createElement("div", {
      className: "bg-white dark:bg-slate-700 rounded-lg border-2 border-purple-200 dark:border-purple-700 p-3 max-h-64 overflow-y-auto"
    }, (() => {
      const allPhotos = [];
      Object.entries(discoveries).forEach(([birdNum, bd]) => {
        (bd.photos || []).forEach(ph => {
          allPhotos.push({
            ...ph,
            birdNumber: birdNum
          });
        });
      });
      if (allPhotos.length === 0) {
        return React.createElement("p", {
          className: "text-sm text-gray-500 text-center py-6"
        }, "Ajoutez d'abord des photos \xE0 vos d\xE9couvertes.");
      }
      return React.createElement("div", {
        className: "grid grid-cols-3 gap-2"
      }, allPhotos.map((photo, idx) => React.createElement("button", {
        key: idx,
        onClick: () => selectProfilePhoto(photo),
        className: "relative rounded-lg overflow-hidden aspect-square group",
        title: "Choisir comme photo de profil"
      }, React.createElement(LazyImage, {
        src: photo.thumbnail || photo.photo,
        alt: "Option photo de profil",
        className: "w-full h-full"
      }), React.createElement("div", {
        className: "absolute inset-0 bg-black opacity-0 group-hover:opacity-40 transition flex items-center justify-center text-white font-bold text-xs"
      }, "Choisir"))));
    })())), React.createElement("div", {
      className: "bg-green-50 dark:bg-green-900 rounded-lg p-4"
    }, React.createElement("h3", {
      className: "font-bold mb-2 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDC41\uFE0F Visites de mon profil public"), React.createElement("div", {
      className: "flex items-center gap-4"
    }, React.createElement("div", {
      className: "text-3xl font-bold text-green-600"
    }, visitCount), React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300"
    }, "visite", visitCount > 1 ? 's' : '', " au total sur votre profil public")), React.createElement("p", {
      className: "text-xs text-gray-500 dark:text-gray-400 mt-2"
    }, "Le compteur s'incr\xE9mente \xE0 chaque fois que quelqu'un consulte votre profil public via votre lien de partage.")), React.createElement("div", {
      className: "bg-blue-50 dark:bg-blue-900 rounded-lg p-4"
    }, React.createElement("h3", {
      className: "font-bold mb-2 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83C\uDF0D Annuaire public"), React.createElement("label", {
      className: "flex items-center gap-3 cursor-pointer"
    }, React.createElement("input", {
      type: "checkbox",
      checked: profileListed,
      onChange: e => updateProfileListed(e.target.checked),
      className: "w-5 h-5 accent-blue-600"
    }), React.createElement("span", {
      className: "text-sm text-gray-700 dark:text-gray-300"
    }, React.createElement("strong", null, "Appara\xEEtre"), " dans l'annuaire des naturalistes")), React.createElement("p", {
      className: "text-xs text-gray-500 dark:text-gray-400 mt-2"
    }, "Votre profil restera accessible via votre lien de partage m\xEAme si vous le masquez de l'annuaire."), React.createElement("a", {
      href: "/profiles",
      target: "_blank",
      rel: "noopener noreferrer",
      className: "inline-block mt-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-4 py-2 rounded-lg transition"
    }, "\uD83C\uDF0D Voir l'annuaire")), React.createElement("div", {
      className: "bg-gray-100 dark:bg-gray-700 rounded-lg p-4"
    }, React.createElement("h3", {
      className: "font-bold mb-2 text-gray-800 dark:text-white"
    }, "\u2139\uFE0F Informations"), React.createElement("div", {
      className: "text-sm text-gray-700 dark:text-gray-300 space-y-1"
    }, React.createElement("p", null, "\u2022 Le th\xE8me est sauvegard\xE9 automatiquement"), React.createElement("p", null, "\u2022 Les oiseaux sont organis\xE9s par r\xE9gion (France, Europe, Afrique, etc.)"), React.createElement("p", null, "\u2022 La num\xE9rotation est unique et continue sur toute la liste"))), React.createElement("div", {
      className: "bg-blue-50 dark:bg-blue-900 rounded-lg p-4"
    }, React.createElement("h3", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDCE7 Contacter l'administrateur"), React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300 mb-3"
    }, "Besoin d'aide ? Mot de passe oubli\xE9 ? Envoyez un message \xE0 l'admin."), React.createElement("form", {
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
            alert('✅ ' + data.message);
            e.target.reset();
          } else {
            alert('❌ ' + data.error);
          }
        } catch (error) {
          console.error('Erreur:', error);
          alert('❌ Erreur lors de l\'envoi du message');
        }
      },
      className: "space-y-3"
    }, React.createElement("div", null, React.createElement("label", {
      className: `block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`
    }, "Sujet (3-100 caract\xE8res)"), React.createElement("input", {
      type: "text",
      name: "subject",
      required: true,
      minLength: "3",
      maxLength: "100",
      placeholder: "Ex: Mot de passe oubli\xE9",
      className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
    })), React.createElement("div", null, React.createElement("label", {
      className: `block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`
    }, "Message (10-1000 caract\xE8res)"), React.createElement("textarea", {
      name: "message",
      required: true,
      minLength: "10",
      maxLength: "1000",
      rows: "4",
      placeholder: "D\xE9crivez votre demande...",
      className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 resize-none"
    })), React.createElement("button", {
      type: "submit",
      className: "w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg transition"
    }, "\uD83D\uDCE8 Envoyer le message"), React.createElement("p", {
      className: "text-xs text-gray-500 dark:text-gray-400"
    }, "\u26A0\uFE0F Limite : 3 messages par heure"))), React.createElement("div", {
      className: "bg-green-50 dark:bg-green-900 rounded-lg p-4"
    }, React.createElement("h3", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDD12 Changer le mot de passe"), React.createElement("form", {
      onSubmit: async e => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const currentPassword = formData.get('current_password');
        const newPassword = formData.get('new_password');
        const confirmPassword = formData.get('confirm_password');
        if (newPassword !== confirmPassword) {
          alert('Les nouveaux mots de passe ne correspondent pas');
          return;
        }
        if (newPassword.length < 6) {
          alert('Le mot de passe doit contenir au moins 6 caractères');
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
            alert('✅ Mot de passe changé avec succès !');
            e.target.reset();
          } else {
            alert('❌ ' + data.error);
          }
        } catch (error) {
          console.error('Erreur:', error);
          alert('❌ Erreur lors du changement de mot de passe');
        }
      },
      className: "space-y-3"
    }, React.createElement("div", null, React.createElement("label", {
      className: `block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`
    }, "Mot de passe actuel"), React.createElement("input", {
      type: "password",
      name: "current_password",
      required: true,
      className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
    })), React.createElement("div", null, React.createElement("label", {
      className: `block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`
    }, "Nouveau mot de passe"), React.createElement("input", {
      type: "password",
      name: "new_password",
      required: true,
      minLength: "6",
      className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
    })), React.createElement("div", null, React.createElement("label", {
      className: `block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`
    }, "Confirmer le nouveau mot de passe"), React.createElement("input", {
      type: "password",
      name: "confirm_password",
      required: true,
      minLength: "6",
      className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
    })), React.createElement("button", {
      type: "submit",
      className: "w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg transition"
    }, "\uD83D\uDD10 Changer le mot de passe"))), user?.is_admin && React.createElement("div", {
      className: "bg-yellow-100 dark:bg-yellow-900 rounded-lg p-4"
    }, React.createElement("h3", {
      className: "font-bold mb-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDC1B Debug Session (Mobile)"), React.createElement("button", {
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
          alert('Erreur: ' + error.message);
        }
      },
      className: "w-full bg-yellow-500 hover:bg-yellow-600 text-white font-bold py-2 px-4 rounded"
    }, "\uD83D\uDD0D Tester la session"), React.createElement("p", {
      className: "text-xs mt-2 text-gray-600 dark:text-gray-300"
    }, "Ouvrez la console (F12) pour voir les logs d\xE9taill\xE9s")))));
  }
  if (view === 'admin' && user?.is_admin) {
    return React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, React.createElement("div", {
      className: "max-w-4xl mx-auto"
    }, React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "\u2699\uFE0F Administration"), React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, "Statistiques et gestion du site")), React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`
    }, adminStats ? React.createElement(React.Fragment, null, React.createElement("div", {
      className: "grid grid-cols-1 md:grid-cols-3 gap-4"
    }, React.createElement("div", {
      className: `${currentTheme.gradient} ${currentTheme.text} rounded-lg p-6 text-center`
    }, React.createElement("div", {
      className: "text-4xl font-bold"
    }, adminStats.total_users), React.createElement("div", {
      className: "text-sm opacity-80 mt-2"
    }, "Utilisateurs")), React.createElement("div", {
      className: "bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-lg p-6 text-center"
    }, React.createElement("div", {
      className: "text-4xl font-bold"
    }, adminStats.active_users || 0), React.createElement("div", {
      className: "text-sm opacity-80 mt-2"
    }, "Utilisateurs actifs"), React.createElement("div", {
      className: "text-xs opacity-60 mt-1"
    }, "(avec photos)")), React.createElement("div", {
      className: "bg-gradient-to-r from-orange-500 to-red-600 text-white rounded-lg p-6 text-center"
    }, React.createElement("div", {
      className: "text-4xl font-bold"
    }, adminStats.storage_mb, " MB"), React.createElement("div", {
      className: "text-sm opacity-80 mt-2"
    }, "Stockage utilis\xE9"))), React.createElement("div", null, React.createElement("h3", {
      className: `font-bold text-xl mb-4 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "\uD83D\uDCCA D\xE9tails des utilisateurs"), React.createElement("div", {
      className: "bg-white dark:bg-slate-700 rounded-lg overflow-hidden border-2 border-gray-200 dark:border-slate-600"
    }, React.createElement("div", {
      className: "overflow-x-auto"
    }, React.createElement("table", {
      className: "w-full"
    }, React.createElement("thead", {
      className: "bg-gray-100 dark:bg-slate-600"
    }, React.createElement("tr", null, React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Utilisateur"), React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Inscription"), React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "D\xE9couvertes"), React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Photos"), React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Stockage"), React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Actions"))), React.createElement("tbody", {
      className: "divide-y divide-gray-200 dark:divide-slate-600"
    }, adminStats.users.map((u, idx) => React.createElement("tr", {
      key: idx,
      className: "hover:bg-gray-50 dark:hover:bg-slate-600"
    }, React.createElement("td", {
      className: `px-4 py-3 font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, u.username), React.createElement("td", {
      className: `px-4 py-3 text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-gray-600'}`
    }, u.created_at), React.createElement("td", {
      className: "px-4 py-3 text-center"
    }, u.discoveries_count > 0 ? `✅ ${u.discoveries_count}` : '❌'), React.createElement("td", {
      className: `px-4 py-3 text-center ${theme === 'dark' ? 'text-slate-300' : 'text-gray-600'}`
    }, u.photos_count > 0 ? React.createElement("span", {
      className: u.photos_count >= 10000 ? 'text-red-600 font-bold' : ''
    }, "\uD83D\uDCF7 ", u.photos_count, " ", u.photos_count >= 10000 ? '⚠️ MAX' : '') : '❌'), React.createElement("td", {
      className: `px-4 py-3 text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-gray-600'}`
    }, u.storage_used ? `${(u.storage_used / (1024 * 1024)).toFixed(1)} MB` : '-'), React.createElement("td", {
      className: "px-4 py-3"
    }, React.createElement("button", {
      onClick: async () => {
        if (!confirm(`⚠️ Réinitialiser le mot de passe de "${u.username}" ?\n\nUn nouveau mot de passe temporaire sera généré.`)) {
          return;
        }
        try {
          const response = await fetch(`/api/admin/reset-password/${u.id}`, {
            method: 'POST',
            credentials: 'same-origin'
          });
          const data = await response.json();
          if (response.ok) {
            alert(`✅ Mot de passe réinitialisé pour ${data.username}\n\n🔑 Mot de passe temporaire:\n${data.temporary_password}\n\n⚠️ Communiquez ce mot de passe à l'utilisateur de manière sécurisée.`);
          } else {
            alert('❌ Erreur: ' + data.error);
          }
        } catch (error) {
          console.error('Erreur:', error);
          alert('❌ Erreur lors de la réinitialisation du mot de passe');
        }
      },
      className: "bg-orange-500 hover:bg-orange-600 text-white text-xs px-3 py-1 rounded transition",
      title: "R\xE9initialiser le mot de passe"
    }, "\uD83D\uDD12 Reset MDP"), React.createElement("button", {
      onClick: async () => {
        try {
          const response = await fetch(`/api/admin/user/${u.id}/photos`, {
            credentials: 'same-origin'
          });
          const data = await response.json();
          if (response.ok) {
            setAdminViewedPhotos(data);
          } else {
            alert('❌ ' + data.error);
          }
        } catch (error) {
          console.error('Erreur:', error);
        }
      },
      className: "bg-blue-500 hover:bg-blue-600 text-white text-xs px-3 py-1 rounded transition mt-1 w-full",
      title: "Voir les photos du compte"
    }, "\uD83D\uDCF7 Photos"), React.createElement("button", {
      onClick: async () => {
        if (!confirm(`⚠️ SUPPRIMER DÉFINITIVEMENT le compte "${u.username}" ?\n\nToutes ses photos, découvertes et données seront irrémédiablement perdues. Cette action est irréversible !`)) {
          return;
        }
        if (!confirm(`Confirmer la suppression définitive du compte "${u.username}" ?`)) {
          return;
        }
        try {
          const response = await fetch(`/api/admin/delete-user/${u.id}`, {
            method: 'POST',
            credentials: 'same-origin'
          });
          const data = await response.json();
          if (response.ok) {
            alert('✅ ' + data.message);
            loadAdminStats();
          } else {
            alert('❌ ' + data.error);
          }
        } catch (error) {
          console.error('Erreur:', error);
          alert('❌ Erreur lors de la suppression');
        }
      },
      className: "bg-red-600 hover:bg-red-700 text-white text-xs px-3 py-1 rounded transition mt-1 w-full",
      title: "Supprimer le compte"
    }, "\uD83D\uDDD1\uFE0F Supprimer"))))))))), adminMessages && React.createElement("div", null, React.createElement("h3", {
      className: `font-bold text-xl mb-4 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "\uD83D\uDCE8 Messages (", adminMessages.unread > 0 && React.createElement("span", {
      className: "text-red-500"
    }, adminMessages.unread, " non lu(s)"), ")"), adminMessages.messages.length > 0 ? React.createElement("div", {
      className: "space-y-3"
    }, adminMessages.messages.map(msg => React.createElement("div", {
      key: msg.id,
      className: `border-2 rounded-lg p-4 ${msg.is_read ? 'bg-gray-50 dark:bg-slate-700 border-gray-300 dark:border-slate-600' : 'bg-blue-50 dark:bg-blue-900 border-blue-400 dark:border-blue-600'}`
    }, React.createElement("div", {
      className: "flex justify-between items-start mb-2"
    }, React.createElement("div", null, React.createElement("h4", {
      className: `font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, msg.is_read ? '' : '🔵 ', msg.subject), React.createElement("p", {
      className: "text-sm text-gray-500 dark:text-gray-400"
    }, "De: ", msg.username, " \u2022 ", new Date(msg.created_at).toLocaleString('fr-FR'))), React.createElement("div", {
      className: "flex gap-2"
    }, !msg.is_read && React.createElement("button", {
      onClick: async () => {
        try {
          await fetch(`/api/messages/mark-read/${msg.id}`, {
            method: 'POST',
            credentials: 'same-origin'
          });
          loadAdminMessages();
        } catch (error) {
          console.error('Erreur:', error);
        }
      },
      className: "bg-green-500 hover:bg-green-600 text-white text-xs px-2 py-1 rounded",
      title: "Marquer comme lu"
    }, "\u2713"), React.createElement("button", {
      onClick: async () => {
        if (!confirm('Supprimer ce message ?')) return;
        try {
          await fetch(`/api/messages/delete/${msg.id}`, {
            method: 'DELETE',
            credentials: 'same-origin'
          });
          loadAdminMessages();
        } catch (error) {
          console.error('Erreur:', error);
        }
      },
      className: "bg-red-500 hover:bg-red-600 text-white text-xs px-2 py-1 rounded",
      title: "Supprimer"
    }, "\uD83D\uDDD1\uFE0F"))), React.createElement("p", {
      className: `text-sm whitespace-pre-wrap ${theme === 'dark' ? 'text-gray-300' : 'text-gray-700'}`
    }, msg.message)))) : React.createElement("div", {
      className: "text-center py-8 bg-gray-100 dark:bg-slate-700 rounded-lg"
    }, React.createElement("p", {
      className: "text-gray-500 dark:text-gray-400"
    }, "Aucun message")))) : React.createElement("div", {
      className: "text-center py-12"
    }, React.createElement("div", {
      className: "text-4xl mb-4"
    }, "\u23F3"), React.createElement("p", {
      className: "text-gray-500"
    }, "Chargement des statistiques...")), adminViewedPhotos && React.createElement("div", {
      className: "mt-6 border-t-2 border-gray-200 dark:border-slate-600 pt-6"
    }, React.createElement("div", {
      className: "flex items-center justify-between mb-4"
    }, React.createElement("h3", {
      className: `font-bold text-xl ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "\uD83D\uDCF7 Photos de ", adminViewedPhotos.username, React.createElement("span", {
      className: "text-sm font-normal text-gray-500 ml-2"
    }, "(", adminViewedPhotos.total_photos, " photos, ", adminViewedPhotos.discovered_count, " esp\xE8ces)")), React.createElement("button", {
      onClick: () => setAdminViewedPhotos(null),
      className: "bg-gray-400 hover:bg-gray-500 text-white px-3 py-1 rounded text-sm font-bold transition"
    }, "\u2716 Fermer")), adminViewedPhotos.photos.length === 0 ? React.createElement("p", {
      className: `text-center py-8 ${theme === 'dark' ? 'text-gray-400' : 'text-gray-500'}`
    }, "Ce compte n'a aucune photo.") : React.createElement("div", {
      className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3"
    }, adminViewedPhotos.photos.map(ph => React.createElement("div", {
      key: ph.id,
      className: "bg-gray-100 rounded-lg overflow-hidden"
    }, React.createElement(LazyImage, {
      src: ph.photo_data,
      alt: `#${ph.bird_number}`,
      className: "w-full h-40"
    }), React.createElement("div", {
      className: "p-2"
    }, React.createElement("div", {
      className: "text-xs font-bold"
    }, "#", ph.bird_number), React.createElement("div", {
      className: "text-xs text-gray-500 truncate"
    }, ph.date || '', " ", ph.location ? '· ' + ph.location : '')))))))));
  }
  const StoryModal = () => {
    if (!activeStory) return null;
    const close = () => {
      setActiveStory(null);
      setStoryBusy(false);
    };
    return React.createElement("div", {
      className: "fixed inset-0 bg-black bg-opacity-80 flex items-center justify-center z-[60] p-3 sm:p-4"
    }, React.createElement("div", {
      className: "bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto"
    }, React.createElement("div", {
      className: "bg-gradient-to-r from-purple-600 to-pink-600 text-white p-4 flex items-center justify-between rounded-t-2xl"
    }, React.createElement("div", null, React.createElement("h3", {
      className: "font-bold text-lg"
    }, "\uD83D\uDCF1 Story Instagram"), React.createElement("p", {
      className: "text-sm text-white/80"
    }, activeStory.bird.nom_francais)), React.createElement("button", {
      onClick: close,
      className: "text-white hover:text-purple-200 text-2xl"
    }, "\u2715")), React.createElement("div", {
      className: "p-4 space-y-4"
    }, React.createElement("div", {
      className: "mx-auto w-48 aspect-[9/16] overflow-hidden rounded-xl border-4 border-gray-200 dark:border-slate-600 shadow-lg"
    }, React.createElement("img", {
      src: activeStory.photo.photo || activeStory.photo.thumbnail,
      alt: "Aper\xE7u story",
      className: "w-full h-full object-cover"
    })), React.createElement("div", null, React.createElement("p", {
      className: "font-bold text-sm mb-2 text-gray-700 dark:text-white"
    }, "Choisissez un design"), React.createElement("div", {
      className: "grid grid-cols-2 gap-2"
    }, storyTemplates.map(t => React.createElement("button", {
      key: t.id,
      onClick: () => setStoryTemplate(t.id),
      className: `px-3 py-2 rounded-lg font-bold text-sm transition border-2 ${storyTemplate === t.id ? 'border-purple-500 bg-purple-50 dark:bg-purple-900 text-purple-700 dark:text-white' : 'border-gray-200 dark:border-slate-600 text-gray-600 dark:text-gray-300 hover:border-purple-300'}`
    }, t.emoji, " ", t.name)))), React.createElement("div", {
      className: "space-y-2"
    }, React.createElement("button", {
      onClick: async () => {
        setStoryBusy(true);
        await shareStory(storyTemplate, activeStory.photo, activeStory.bird);
        setStoryBusy(false);
      },
      disabled: storyBusy,
      className: "w-full bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-bold py-3 rounded-xl transition disabled:opacity-50 flex items-center justify-center gap-2"
    }, storyBusy ? '⏳ Génération...' : '📤 Partager sur Instagram'), React.createElement("button", {
      onClick: async () => {
        setStoryBusy(true);
        await downloadStory(storyTemplate, activeStory.photo, activeStory.bird);
        setStoryBusy(false);
      },
      disabled: storyBusy,
      className: "w-full bg-gray-200 dark:bg-slate-600 text-gray-700 dark:text-white font-bold py-3 rounded-xl hover:bg-gray-300 dark:hover:bg-slate-500 transition disabled:opacity-50"
    }, "\u2B07\uFE0F T\xE9l\xE9charger l'image")), React.createElement("p", {
      className: "text-xs text-gray-500 dark:text-gray-400 text-center"
    }, "Le partage ouvre le panneau natif de votre t\xE9l\xE9phone, o\xF9 vous pourrez choisir \xAB Story Instagram \xBB. Si le partage n'est pas disponible, l'image est t\xE9l\xE9charg\xE9e."))));
  };
  const DebugPanel = () => {
    if (!user?.is_admin || debugLogs.length === 0) return null;
    return React.createElement("div", {
      className: "fixed bottom-4 right-4 z-50 bg-black bg-opacity-90 text-white p-3 rounded-lg max-w-md w-full max-h-64 overflow-y-auto text-xs font-mono shadow-2xl"
    }, React.createElement("div", {
      className: "flex justify-between items-center mb-2 border-b border-gray-600 pb-2"
    }, React.createElement("span", {
      className: "font-bold"
    }, "\uD83D\uDC1B Debug Logs (Admin)"), React.createElement("button", {
      onClick: () => setDebugLogs([]),
      className: "text-red-400 hover:text-red-300"
    }, "\u2716")), debugLogs.map((log, i) => React.createElement("div", {
      key: i,
      className: `py-1 ${log.type === 'error' ? 'text-red-400' : 'text-green-400'}`
    }, React.createElement("span", {
      className: "text-gray-500"
    }, log.timestamp), " ", log.message)));
  };
  return React.createElement(React.Fragment, null, React.createElement(DebugPanel, null), null);
};
const root = document.getElementById('root');
if (root) {
  ReactDOM.createRoot(root).render(React.createElement(BirdPokedex, null));
}