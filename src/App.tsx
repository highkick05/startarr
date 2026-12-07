import React, { useEffect, useRef, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { GridStack } from 'gridstack';
import 'gridstack/dist/gridstack.min.css';
import { Plus, X, Link2, Loader2, LayoutGrid, Search, Globe, Settings, ChevronLeft, Trash2, Image as ImageIcon, Video as VideoIcon, Upload, Trash, LogOut, User, ArrowRight, Sparkles, Check, RefreshCw, Terminal as TerminalIcon, Sliders, Download, FileUp, AlertCircle, HardDrive } from 'lucide-react';
import { ShortcutItem } from './types';
import { AuthContext, getAuthToken, registerBeforeLogoutFlush } from './Auth.tsx';
import { StartarrLogo } from './components/StartarrLogo';
import { getActualDomain, getDomainBrand, getSubdomainAppSlug, isRegionalCountryDomain, isLocalOrSelfHostedHost } from './utils/domain';

const TerminalWidget = React.lazy(() => import('./components/TerminalWidget').then(m => ({ default: m.TerminalWidget })));

type LayoutSize = 'small' | 'medium' | 'large';

const DEFAULT_CATEGORIES: string[] = [
  "3D & Animation", "AI Tools", "Airlines", "Analytics", "Antiques", "APIs & Microservices",
  "Art Supplies", "Audiobooks", "Automotive", "Aviation", "Banking", "Beauty & Fashion",
  "Bicycles", "Big Data", "Board Games", "Boating & Sailing", "Breweries & Wineries",
  "Car Rentals", "Cars & Trucks", "CI/CD", "Cloud Services", "Coffee & Tea", "Collaboration",
  "Collectibles", "Comics & Anime", "Communication", "Concerts", "Cosmetics", "CRM",
  "Crypto & Web3", "Data Science", "Databases", "Dating", "Deals & Coupons", "Delivery",
  "Design", "Development", "DevOps", "DIY & Crafts", "Education", "Entertainment",
  "Environment", "Esports", "Events & Ticketing", "Extreme Sports", "Family & Kids",
  "Farming & Agriculture", "Fashion & Apparel", "Festivals", "Finance", "Fitness & Health",
  "Fitness Equipment", "Food & Drink", "Freelance", "Game Dev", "Games", "Government",
  "Groceries", "Haircare", "Hardware", "History", "Home Improvement", "Hosting", "Hotels",
  "HR", "Hunting & Fishing", "Investing", "IoT", "Jewelry", "Job Search", "Language Learning",
  "Legal", "Lifestyle", "Local News", "Machine Learning", "Maps & Navigation", "Marketing",
  "Martial Arts", "Meal Kits", "Mobile Dev", "Motorcycles", "Museums & Arts", "Music & Audio",
  "Musical Instruments", "Networking", "News & Media", "Nightlife", "Non-profit",
  "Online Courses", "OS & Systems", "Outdoors", "Personal Finance", "Pets", "Philosophy",
  "Photography", "Podcasts", "Politics", "Productivity", "Public Transit", "Reading",
  "Real Estate", "Religion & Spirituality", "Research", "Restaurants", "Robotics",
  "RVs & Camping", "Security", "Shopping", "Skincare", "Smart Home", "Social", "Software",
  "Space & Science", "Sports", "Streaming", "Sustainability", "Team Sports", "Testing & QA",
  "Theater", "Travel", "Travel Planning", "Utilities", "Video Editing", "Video Meetings",
  "Volunteering", "VR & AR", "Weather", "Work", "Writing", "Yoga & Pilates"
];

const PRESET_BACKGROUNDS = [
  { id: 'preset-cyber-workstation', name: 'Cyber Station', url: '/default-background.jpg' },
  { id: 'preset-matrix-code', name: 'Matrix Rain', url: '/backgrounds/matrix-code.jpg' },
];

const escapeHtml = (str: string): string =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getIconBadgeStyle = (size: LayoutSize): string => {
  const fontSize = size === 'small' ? '8.5px' : size === 'large' ? '12px' : '10px';
  const pad = size === 'small' ? '1.5px 3.5px' : size === 'large' ? '2.5px 5.5px' : '2px 4.5px';
  return `bottom: 2px; right: 2px; max-width: calc(100% - 4px); padding: ${pad}; font-size: ${fontSize}; line-height: 1.05; letter-spacing: 0.05em; font-family: 'Anton', Impact, 'Arial Black', sans-serif; background-color: #ffffff; color: #000000; border-radius: 4px; border: 1.5px solid rgba(0, 0, 0, 0.85); box-shadow: 0 2px 6px rgba(0, 0, 0, 0.65);`;
};

export const isMonochromeOrBlackIcon = (url?: string): boolean => {
  if (!url) return false;
  const lower = url.toLowerCase();
  return lower.includes('jsdelivr.net/npm/simple-icons') || 
         lower.includes('/simple-icons@') || 
         lower.includes('/simple-icons/') ||
         lower.includes('/white') || 
         lower.includes('/000000') ||
         lower.includes('/black');
};

export const getFaviconUrl = (url: string) => {
  try {
    const domain = new URL(url).hostname;
    const actualDomain = getActualDomain(url);
    if (actualDomain) {
      return `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${actualDomain}&size=128`;
    }
    return domain ? `https://icon.horse/icon/${domain}` : '/default-globe.svg';
  } catch {
    return '/default-globe.svg';
  }
};

export const isJunkWikiIcon = (url?: string): boolean => {
  if (!url) return false;
  const l = url.toLowerCase();
  return l.includes('wiktionary') || l.includes('wikipedia') || l.includes('wikiquote') ||
         l.includes('wikisource') || l.includes('wikibooks') || l.includes('wikimedia') ||
         l.includes('wikidata') || l.includes('commons') || l.includes('screenshot') ||
         l.includes('fools') || l.includes('script') || l.includes('alphabet') ||
         l.includes('character') || l.includes('font') || l.includes('multilingual');
};

const SHORT_DOMAIN_BRAND_ALIASES: Record<string, string[]> = {
  x: ['x', 'twitter'],
  twitter: ['x', 'twitter'],
  youtu: ['youtube'],
  fb: ['facebook'],
  ig: ['instagram'],
  redd: ['reddit'],
  gh: ['github'],
  t: ['telegram']
};

export const extractRepoIconSlug = (ico?: string): string | null => {
  if (!ico) return null;
  const lower = ico.toLowerCase();
  if (
    lower.includes('homarr-labs/dashboard-icons/') ||
    lower.includes('selfhst/icons/') ||
    lower.includes('walkxcode/dashboard-icons/') ||
    lower.includes('jsdelivr.net/npm/simple-icons')
  ) {
    const file = lower.split('/').pop() || '';
    const slug = file.replace(/\.(svg|png|webp|jpg|jpeg)$/i, '');
    return slug || null;
  }
  if (lower.includes('cdn.simpleicons.org/')) {
    const after = lower.split('cdn.simpleicons.org/')[1] || '';
    const slug = after.split('/')[0]?.split('?')[0] || '';
    return slug || null;
  }
  return null;
};

export const doesRepoIconMatchUrl = (ico: string, url?: string): boolean => {
  const repoSlug = extractRepoIconSlug(ico);
  if (repoSlug === null) return true;
  if (!url) return true;
  if (isLocalOrSelfHostedHost(url)) return true;

  const cleanRepo = repoSlug.replace(/[^a-z0-9]/g, '');
  if (!cleanRepo) return false;

  const brandSlug = getDomainBrand(url).toLowerCase().replace(/[^a-z0-9]/g, '');
  const subSlug = getSubdomainAppSlug(url).toLowerCase().replace(/[^a-z0-9]/g, '');

  const allowed = new Set<string>();
  if (brandSlug) {
    allowed.add(brandSlug);
    const aliases = SHORT_DOMAIN_BRAND_ALIASES[brandSlug];
    if (aliases) aliases.forEach(a => allowed.add(a));
  }
  if (subSlug) {
    allowed.add(subSlug);
    const subAliases = SHORT_DOMAIN_BRAND_ALIASES[subSlug];
    if (subAliases) subAliases.forEach(a => allowed.add(a));
  }

  return allowed.has(cleanRepo);
};

export const getIconQualityScore = (ico: string, url?: string): number => {
  if (!ico || isJunkWikiIcon(ico)) return 0;
  if (url && !doesRepoIconMatchUrl(ico, url)) return 0;

  const lower = ico.toLowerCase();
  const regional = url ? isRegionalCountryDomain(url) : false;
  if (regional) {
    if ((lower.includes('apple-touch-icon') || lower.includes('web-icon') || lower.includes('logo') || lower.includes('brand')) && !lower.endsWith('.ico')) return 100;
    if (lower.includes('gstatic.com/faviconv2')) return 92;
    if (lower.includes('unavatar.io')) return 88;
    if (lower.includes('homarr-labs/dashboard-icons')) return 84;
    if (lower.includes('selfhst/icons')) return 82;
    if (lower.includes('walkxcode/dashboard-icons')) return 80;
    if (lower.includes('cdn.simpleicons.org') && !isMonochromeOrBlackIcon(ico)) return 78;
    if (lower.includes('icon.horse')) return 40;
    if (isMonochromeOrBlackIcon(ico)) return 10;
    return 50;
  }

  if (lower.includes('homarr-labs/dashboard-icons')) return 100;
  if (lower.includes('selfhst/icons')) return 95;
  if (lower.includes('walkxcode/dashboard-icons')) return 90;
  if (lower.includes('cdn.simpleicons.org') && !isMonochromeOrBlackIcon(ico)) return 85;
  if ((lower.includes('logo') || lower.includes('apple-touch-icon') || lower.includes('web-icon') || lower.includes('brand') || lower.includes('twimg.com')) && !lower.endsWith('.ico')) return 80;
  if ((lower.includes('wikimedia.org') || lower.includes('wikipedia.org')) && !isJunkWikiIcon(ico)) return 75;
  if (lower.includes('unavatar.io')) return 65;
  if (lower.includes('gstatic.com/faviconv2')) return 55;
  if (lower.includes('icon.horse')) return 40;
  if (isMonochromeOrBlackIcon(ico)) return 10;
  return 50;
};

export const pickBestColouredIcon = (icons: string[], url?: string): string => {
  if (!icons || icons.length === 0) {
    return url ? getFaviconUrl(url) : '/default-globe.svg';
  }

  const valid = icons.filter(
    i =>
      i &&
      i !== '/default-globe.svg' &&
      !i.includes('default-globe.svg') &&
      !isJunkWikiIcon(i) &&
      doesRepoIconMatchUrl(i, url)
  );
  const coloured = valid.filter(i => !isMonochromeOrBlackIcon(i));
  const regional = url ? isRegionalCountryDomain(url) : false;

  // Special check: If this is an X / Twitter shortcut, prefer the official X icon over older birds if available
  const isX = url && (getActualDomain(url) === 'x.com' || getActualDomain(url) === 'twitter.com');
  if (isX) {
    const xIcon = coloured.find(i => i.includes('/x.') || i.endsWith('/x.svg') || i.endsWith('/x.png') || i.includes('simpleicons.org/x'));
    if (xIcon) return xIcon;
  }

  if (coloured.length > 0) {
    // Regional country-code domains (.com.au, .co.uk, .co.nz, etc.): prioritize authentic site/domain logos over homelab catalogs
    if (regional) {
      const siteTouchOrVector = coloured.find(i => {
        const il = i.toLowerCase();
        return (
          extractRepoIconSlug(i) === null &&
          (il.includes('apple-touch-icon') || il.includes('web-icon') || (il.includes('logo') && il.split('?')[0].endsWith('.svg'))) &&
          !il.endsWith('.ico')
        );
      });
      if (siteTouchOrVector) return siteTouchOrVector;

      const siteLogoRegional = coloured.find(i => {
        const il = i.toLowerCase();
        return extractRepoIconSlug(i) === null && (il.includes('logo') || il.includes('brand')) && !il.endsWith('.ico');
      });
      if (siteLogoRegional) return siteLogoRegional;

      const gFaviconRegional = coloured.find(i => i.includes('gstatic.com/faviconV2'));
      if (gFaviconRegional) return gFaviconRegional;

      const unavatarRegional = coloured.find(i => i.includes('unavatar.io'));
      if (unavatarRegional) return unavatarRegional;
    }

    // 1. Homarr Dashboard Icons (vector SVG first, then PNG) — exact brand/subdomain matches only
    const homarrSvg = coloured.find(i => i.includes('homarr-labs/dashboard-icons') && i.endsWith('.svg'));
    if (homarrSvg) return homarrSvg;
    const homarrPng = coloured.find(i => i.includes('homarr-labs/dashboard-icons') && i.endsWith('.png'));
    if (homarrPng) return homarrPng;

    // 2. Selfh.st Icons (vector SVG first, then PNG)
    const selfhstSvg = coloured.find(i => i.includes('selfhst/icons') && i.endsWith('.svg'));
    if (selfhstSvg) return selfhstSvg;
    const selfhstPng = coloured.find(i => i.includes('selfhst/icons') && i.endsWith('.png'));
    if (selfhstPng) return selfhstPng;

    // 3. Walkxcode dashboard colored vector / PNG
    const walkxSvg = coloured.find(i => i.includes('walkxcode/dashboard-icons') && i.endsWith('.svg'));
    if (walkxSvg) return walkxSvg;
    const walkxPng = coloured.find(i => i.includes('walkxcode/dashboard-icons') && i.endsWith('.png'));
    if (walkxPng) return walkxPng;

    // 4. SimpleIcons official brand-color vector
    const simpleColoured = coloured.find(i => i.includes('cdn.simpleicons.org') && !isMonochromeOrBlackIcon(i));
    if (simpleColoured) return simpleColoured;

    // 5. High-res site logo or apple touch icon directly from site
    const siteLogo = coloured.find(i => {
      const il = i.toLowerCase();
      return (il.includes('logo') || il.includes('apple-touch-icon') || il.includes('web-icon') || il.includes('brand') || il.includes('twimg.com')) && !il.endsWith('.ico');
    });
    if (siteLogo) return siteLogo;

    // 6. Official Wikipedia / Wikimedia Commons Brand Logo - strictly verified
    const wikiLogo = coloured.find(i => 
      (i.includes('wikimedia.org') || i.includes('wikipedia.org')) && 
      !isJunkWikiIcon(i)
    );
    if (wikiLogo) return wikiLogo;

    // 7. Unavatar high-resolution domain logo
    const unavatar = coloured.find(i => i.includes('unavatar.io'));
    if (unavatar) return unavatar;

    // 8. Authentic domain social favicon (128px) — preferred over icon.horse generated letter tiles
    const gFavicon = coloured.find(i => i.includes('gstatic.com/faviconV2'));
    if (gFavicon) return gFavicon;

    // 9. icon.horse domain icon
    const horse = coloured.find(i => i.includes('icon.horse'));
    if (horse) return horse;

    // 10. First non-ico colored candidate
    const nonIco = coloured.find(i => !i.toLowerCase().endsWith('.ico'));
    if (nonIco) return nonIco;

    return coloured[0];
  }

  // If only black/white icons exist in candidate list, fall back to high-res domain favicon instead of black
  if (url) {
    const favicon = getFaviconUrl(url);
    if (favicon && favicon !== '/default-globe.svg' && !isMonochromeOrBlackIcon(favicon)) {
      return favicon;
    }
  }

  return valid[0] || '/default-globe.svg';
};

export const apiFetch = (url: string, options: RequestInit = {}) => {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(url, {
    credentials: 'include',
    ...options,
    headers
  });
};

export default function App() {
  const { user, logout, reloadProfile } = React.useContext(AuthContext);
  const [dataLoaded, setDataLoaded] = useState(false);

  const isSameCachedUser = useMemo(() => {
    try {
      return Boolean(user?.id !== undefined && localStorage.getItem('cache_user_id') === String(user.id));
    } catch {
      return false;
    }
  }, [user?.id]);

  const [backgrounds, setBackgrounds] = useState<any[]>([]);
  const [activeBackground, setActiveBackground] = useState<string>(() => {
    try {
      if (user?.id !== undefined && localStorage.getItem('cache_user_id') === String(user.id)) {
        const saved = localStorage.getItem('activeBackground');
        if (saved && saved !== 'undefined' && saved !== 'null') {
          return saved;
        }
      }
    } catch (e) {}
    return '';
  });
  
  const [tintColor, setTintColor] = useState<string>(() => {
    try {
      if (user?.id !== undefined && localStorage.getItem('cache_user_id') === String(user.id)) {
        const saved = localStorage.getItem('tintColor');
        if (saved) return saved;
      }
    } catch (e) {}
    return '#000000';
  });

  const [tintOpacity, setTintOpacity] = useState<number>(() => {
    try {
      if (user?.id !== undefined && localStorage.getItem('cache_user_id') === String(user.id)) {
        const saved = localStorage.getItem('tintOpacity');
        if (saved !== null && saved !== undefined && saved !== '') return Number(saved);
      }
    } catch (e) {}
    return 40;
  });

  const [uiOpacity, setUiOpacity] = useState<number>(() => {
    try {
      if (user?.id !== undefined && localStorage.getItem('cache_user_id') === String(user.id)) {
        const saved = localStorage.getItem('uiOpacity');
        if (saved !== null && saved !== undefined && saved !== '') return Number(saved);
      }
    } catch (e) {}
    return 50;
  });

  const [uiBlur, setUiBlur] = useState<number>(() => {
    try {
      if (user?.id !== undefined && localStorage.getItem('cache_user_id') === String(user.id)) {
        const saved = localStorage.getItem('uiBlur');
        if (saved !== null && saved !== undefined && saved !== '') return Number(saved);
      }
    } catch (e) {}
    return 16;
  });

  const bgVideoRef = useRef<HTMLVideoElement | null>(null);

  const clearEarlyBodyBg = () => {
    try {
      const earlyStyle = document.getElementById('early-bg-style');
      if (earlyStyle && earlyStyle.textContent) {
        earlyStyle.textContent = '';
      }
    } catch (e) {}
  };

  const changeBackground = (bgUrl: string) => {
    setActiveBackground(bgUrl);
    try {
      localStorage.setItem('activeBackground', bgUrl);
      clearEarlyBodyBg();
    } catch (e) {}
  };

  const gridContainerRef = useRef<HTMLDivElement>(null);

  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const saveGridStateRef = useRef<() => void>(() => {});
  const debouncedSaveGridState = (delay = 200) => {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      saveGridStateRef.current();
    }, delay);
  };

  const gridInstance = useRef<GridStack | null>(null);
  const itemRegistry = useRef<Map<string, ShortcutItem>>(new Map());
  const isDraggingRef = useRef<boolean>(false);
  const deletedIdsRef = useRef<Set<string>>(new Set());
  const pendingRemovedIdsRef = useRef<Set<string>>(new Set());
  const lastDragPointerRef = useRef<{ x: number; y: number } | null>(null);
  const syncGridFromShortcutsRef = useRef<(list: ShortcutItem[]) => void>(() => {});

  const [layoutSize, setLayoutSize] = useState<LayoutSize>(() => {
    try {
      if (user?.id !== undefined && localStorage.getItem('cache_user_id') === String(user.id)) {
        const saved = localStorage.getItem('layoutSize');
        if (saved === 'small' || saved === 'medium' || saved === 'large') {
          return saved;
        }
      }
    } catch (e) {}
    return 'medium';
  });
  const layoutSizeRef = useRef<LayoutSize>(layoutSize);
  useEffect(() => {
    layoutSizeRef.current = layoutSize;
  }, [layoutSize]);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const saveStatusTimeoutRef = useRef<any>(null);
  const [backupRestoring, setBackupRestoring] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  const pendingSettingsRef = useRef<Record<string, any>>({});
  const isSavingSettingsRef = useRef<boolean>(false);

  const saveSettingsToDb = async (partialSettings: Record<string, any>, retries = 3): Promise<boolean> => {
    pendingSettingsRef.current = { ...pendingSettingsRef.current, ...partialSettings };
    if (isSavingSettingsRef.current) {
      return true;
    }

    isSavingSettingsRef.current = true;
    setSaveStatus('saving');
    let overallOk = true;

    try {
      while (Object.keys(pendingSettingsRef.current).length > 0) {
        const payload = { ...pendingSettingsRef.current };
        pendingSettingsRef.current = {};

        let sent = false;
        for (let attempt = 1; attempt <= retries; attempt++) {
          try {
            const res = await apiFetch('/api/settings', {
              method: 'PUT',
              keepalive: true,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
            if (res.ok) {
              sent = true;
              break;
            }
          } catch (e) {
            console.warn(`[Settings] Save attempt ${attempt} failed:`, e);
            if (attempt < retries) {
              await new Promise(r => setTimeout(r, attempt * 250));
            }
          }
        }

        if (!sent) {
          overallOk = false;
          // Re-queue unsent fields beneath any newer updates that arrived while in-flight
          pendingSettingsRef.current = { ...payload, ...pendingSettingsRef.current };
          break;
        }
      }
    } finally {
      isSavingSettingsRef.current = false;
    }

    if (overallOk) {
      setSaveStatus('saved');
      if (saveStatusTimeoutRef.current) clearTimeout(saveStatusTimeoutRef.current);
      saveStatusTimeoutRef.current = setTimeout(() => setSaveStatus('idle'), 2500);
      return true;
    } else {
      setSaveStatus('error');
      return false;
    }
  };

  const [shortcuts, setShortcuts] = useState<ShortcutItem[]>(() => {
    const saved = isSameCachedUser
      ? (() => {
          try {
            return localStorage.getItem('shortcuts');
          } catch {
            return null;
          }
        })()
      : null;
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed)) {
          const sanitized: any[] = [];
          parsed.forEach((p: any) => {
            if (!p) return;
            if (p.type === 'container' && p.children && Array.isArray(p.children)) {
              const validChildren: any[] = [];
              p.children.forEach((c: any) => {
                if (c && (c.type === 'container' || c.type === 'widget' || c.widgetType === 'terminal' || c.type === 'category')) {
                  sanitized.push(c);
                } else if (c) {
                  validChildren.push({
                    ...c,
                    w: 1,
                    h: (!c.h || c.h < 8) ? 8 : c.h
                  });
                }
              });
              sanitized.push({ ...p, children: validChildren });
            } else {
              sanitized.push(p);
            }
          });
          return sanitized.filter((p: any) => !!p).map((p: any) => ({
            ...p,
            w: p?.type === 'app' ? 1 : p?.w,
            h: (p.type === 'app' && (!p.h || p.h < 8)) ? 8 : (p.type === 'category' && (!p.h || p.h < 4) ? 4 : (p.type === 'container' && (!p.h || p.h < 8) ? (p.h ? p.h * 8 : 12) : ((p.type === 'widget' || p.widgetType === 'terminal') && (!p.h || p.h < 12) ? 24 : p.h)))
          }));
        }
      } catch (e) {
        console.error('Failed to parse shortcuts', e);
      }
    }
    return [];
  });

  const shortcutsRef = useRef<ShortcutItem[]>(shortcuts);
  useEffect(() => {
    shortcutsRef.current = shortcuts;
  }, [shortcuts]);

  const updateShortcutDynamically = (id: string, updates: Partial<ShortcutItem>) => {
    const strId = String(id);

    // 1. Update the registry immediately so saveGridState always reads latest metadata
    const existing = itemRegistry.current.get(strId);
    if (existing) {
      itemRegistry.current.set(strId, { ...existing, ...updates });
    }

    // 2. Update React state cleanly without destroying or remounting GridStack
    const persistentKeys = Object.keys(updates).filter(k => k !== 'isLoading');
    setShortcuts(prev => {
      const updateDeep = (list: ShortcutItem[]): ShortcutItem[] => {
        return list.map(item => {
          if (String(item.id) === strId) {
            const merged = { ...item, ...updates };
            itemRegistry.current.set(strId, merged);
            return merged;
          }
          if (item.children) {
            return { ...item, children: updateDeep(item.children) };
          }
          return item;
        });
      };
      const updated = updateDeep(prev);
      shortcutsRef.current = updated;

      if (persistentKeys.length > 0) {
        if (gridInstance.current && allowSave.current) {
          // Persist via saveGridState so live drag/container positions are always authoritative
          debouncedSaveGridState(100);
        } else {
          const cleanForStorage = (list: ShortcutItem[]): ShortcutItem[] => {
            return list.map(item => {
              const { isLoading, ...rest } = item;
              if (rest.children) {
                return { ...rest, children: cleanForStorage(rest.children) };
              }
              return rest as ShortcutItem;
            });
          };
          const cleanUpdated = cleanForStorage(updated);
          try {
            localStorage.setItem('shortcuts', JSON.stringify(cleanUpdated));
          } catch (e) {}
          if (allowSave.current) {
            saveSettingsToDb({ shortcuts_json: JSON.stringify(cleanUpdated) });
          }
        }
      }
      return updated;
    });

    // 3. Update the DOM element directly in-place
    const el = document.querySelector(`[gs-id="${strId}"]`);
    if (el) {
       const item = { ...(itemRegistry.current.get(strId) || existing), ...updates } as ShortcutItem;
       const titleEl = el.querySelector('span.font-medium');
       if (titleEl && updates.title !== undefined) {
         titleEl.textContent = updates.title || 'Unknown';
       }
       const imgWrapperEl = el.querySelector('.flex-1 > div');
       const imgEl = el.querySelector('img');
       if (imgEl && imgWrapperEl) {
          const defaultIcon = '/default-globe.svg';
          const domain = (() => { try { return new URL(item.url).hostname; } catch { return ''; } })();
          const actualDomain = (() => { try { return getActualDomain(item.url); } catch { return ''; } })();
          const primaryIcon = item.iconUrl || (actualDomain ? `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${actualDomain}&size=128` : (domain ? `https://icon.horse/icon/${domain}` : defaultIcon));
          
          if (updates.iconUrl !== undefined || updates.url !== undefined || updates.title !== undefined) {
             imgEl.src = item.iconUrl || primaryIcon;
             imgEl.setAttribute('onload', `if(this.naturalWidth > 0 && this.naturalWidth <= 1 && this.naturalHeight <= 1) { this.onerror=null; this.src='${defaultIcon}'; }`);
             imgEl.setAttribute('onerror', `this.onerror=null; this.src='${defaultIcon}';`);
             imgEl.dataset.fallback = '0';
          }
          if (updates.invertIcon !== undefined) {
            imgEl.style.filter = item.invertIcon ? 'invert(1)' : 'none';
          }
          if (updates.iconBackground !== undefined) {
            const wrapper = imgWrapperEl as HTMLElement;
            wrapper.style.backgroundColor = item.iconBackground === 'white' ? 'white' : item.iconBackground === 'black' ? 'black' : 'transparent';
            if (item.iconBackground === 'white' || item.iconBackground === 'black') {
              wrapper.classList.add('p-2');
            } else {
              wrapper.classList.remove('p-2');
            }
          }

          // Handle busy loading indicator (clean, minimal corner spinner)
          if (updates.isLoading !== undefined) {
            const busyIndicator = imgWrapperEl.querySelector('.busy-indicator');
            const busyBadge = imgWrapperEl.querySelector('.busy-badge');
            if (busyBadge) busyBadge.remove();

            if (updates.isLoading) {
              if (!busyIndicator) {
                const indicatorDiv = document.createElement('div');
                indicatorDiv.className = 'busy-indicator absolute top-1 right-1 z-20 flex items-center justify-center w-4 h-4 rounded-full bg-neutral-900/90 border border-neutral-700/80 shadow-md pointer-events-none transition-all duration-200';
                indicatorDiv.innerHTML = `
                  <svg class="animate-spin w-2.5 h-2.5 text-blue-400" viewBox="0 0 24 24" fill="none">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                `;
                imgWrapperEl.appendChild(indicatorDiv);
              }
            } else {
              if (busyIndicator) busyIndicator.remove();
            }
          }

          // Handle bottom-right magazine title badge text live in-place
          if (updates.badgeText !== undefined) {
            const trimmedBadge = (item.badgeText || '').trim();
            let badgeEl = imgWrapperEl.querySelector('.icon-badge') as HTMLElement | null;
            if (trimmedBadge) {
              if (!badgeEl) {
                badgeEl = document.createElement('span');
                badgeEl.className = 'icon-badge absolute z-20 uppercase truncate pointer-events-none select-none';
                imgWrapperEl.appendChild(badgeEl);
              }
              badgeEl.setAttribute('style', getIconBadgeStyle(layoutSize));
              badgeEl.textContent = trimmedBadge;
            } else if (badgeEl) {
              badgeEl.remove();
            }
          }
       }
       
       // Handle category titles
       const h2El = el.querySelector('h2');
       if (h2El && updates.title !== undefined) {
           h2El.textContent = updates.title || 'Unknown';
       }
       
       // Handle container titles
       const h3El = el.querySelector('h3');
       if (h3El && updates.title !== undefined) {
           h3El.textContent = updates.title || 'Unknown';
       }
       
       // Handle onclick URL
       const contentEl = el.querySelector('.grid-stack-item-content');
       if (contentEl && item.type === 'app' && updates.url !== undefined) {
          contentEl.setAttribute('onclick', `if(!this.parentElement.classList.contains('ui-draggable-dragging') && !this.parentElement.classList.contains('grid-stack-item-dragging')) window.open('${updates.url}', '_blank')`);
       }
    }
  };

  useEffect(() => {
    if (user?.id !== undefined) {
      try {
        localStorage.setItem('cache_user_id', String(user.id));
      } catch (e) {}
    }

    apiFetch('/api/settings')
      .then(res => res.ok ? res.json() : null)
      .then(settings => {
        let layoutWillRemount = false;
        if (settings) {
          if (settings.layout_size) {
            if (settings.layout_size !== layoutSizeRef.current) {
              layoutWillRemount = true;
            }
            layoutSizeRef.current = settings.layout_size;
            setLayoutSize(settings.layout_size);
            try { localStorage.setItem('layoutSize', settings.layout_size); } catch (e) {}
          }
          if (settings.active_background) {
            if (settings.active_background.includes('photo-1472214103451')) {
              changeBackground('/default-background.jpg');
            } else {
              changeBackground(settings.active_background);
            }
          } else {
            setActiveBackground(prev => {
              if (prev) return prev;
              changeBackground('/default-background.jpg');
              return '/default-background.jpg';
            });
          }
          if (settings.tint_color) {
            setTintColor(settings.tint_color);
            try { localStorage.setItem('tintColor', settings.tint_color); } catch (e) {}
          }
          if (settings.tint_opacity !== null && settings.tint_opacity !== undefined) {
            setTintOpacity(settings.tint_opacity);
            try { localStorage.setItem('tintOpacity', String(settings.tint_opacity)); } catch (e) {}
          }
          if (settings.ui_opacity !== null && settings.ui_opacity !== undefined) {
            setUiOpacity(settings.ui_opacity);
            try { localStorage.setItem('uiOpacity', String(settings.ui_opacity)); } catch (e) {}
          }
          if (settings.ui_blur !== null && settings.ui_blur !== undefined) {
            setUiBlur(settings.ui_blur);
            try { localStorage.setItem('uiBlur', String(settings.ui_blur)); } catch (e) {}
          }
          if (settings.show_recycle_bin !== undefined) {
            const nextShowRb = !!settings.show_recycle_bin;
            if (nextShowRb !== showRecycleBinRef.current) {
              layoutWillRemount = true;
            }
            showRecycleBinRef.current = nextShowRb;
            setShowRecycleBin(nextShowRb);
            try { localStorage.setItem('showRecycleBin', String(nextShowRb)); } catch (e) {}
          }
          if (settings.recycle_bin_json) {
             try {
               const parsedRb = JSON.parse(settings.recycle_bin_json);
               if (Array.isArray(parsedRb)) {
                 setRecycleBin(parsedRb);
                 try { localStorage.setItem('recycleBin', JSON.stringify(parsedRb)); } catch (e) {}
               }
             } catch(e) {}
          }
        }
        if (settings && settings.shortcuts_json !== undefined && settings.shortcuts_json !== null) {
          try {
            const parsed = JSON.parse(settings.shortcuts_json);
            if (parsed && Array.isArray(parsed)) {
              // Un-nest any containers or widgets that may have accidentally been dropped inside another container's children
              const sanitized: any[] = [];
              parsed.forEach((p: any) => {
                if (!p) return;
                if (p.type === 'container' && p.children && Array.isArray(p.children)) {
                  const validChildren: any[] = [];
                  p.children.forEach((c: any) => {
                    if (c && (c.type === 'container' || c.type === 'widget' || c.widgetType === 'terminal' || c.type === 'category')) {
                      sanitized.push(c); // Hoist accidental nested container back to top-level
                    } else if (c) {
                      validChildren.push({
                        ...c,
                        w: 1,
                        iconUrl: (c?.type === 'app' && (isMonochromeOrBlackIcon(c?.iconUrl) || isJunkWikiIcon(c?.iconUrl)))
                          ? (getFaviconUrl(c?.url) || c?.iconUrl)
                          : c?.iconUrl,
                        h: (!c.h || c.h < 8) ? 8 : c.h
                      });
                    }
                  });
                  sanitized.push({ ...p, children: validChildren });
                } else {
                  sanitized.push(p);
                }
              });

              const sanitizedClean = sanitized.filter((p: any) => !!p).map((p: any) => ({
                ...p,
                w: p?.type === 'app' ? 1 : p?.w,
                iconUrl: (p?.type === 'app' && (isMonochromeOrBlackIcon(p?.iconUrl) || isJunkWikiIcon(p?.iconUrl)))
                  ? (getFaviconUrl(p?.url) || p?.iconUrl)
                  : p?.iconUrl,
                h: (p.type === 'app' && (!p.h || p.h < 8)) ? 8 : (p.type === 'category' && (!p.h || p.h < 4) ? 4 : (p.type === 'container' && (!p.h || p.h < 8) ? (p.h ? p.h * 8 : 12) : ((p.type === 'widget' || p.widgetType === 'terminal') && (!p.h || p.h < 12) ? 24 : p.h)))
              }));

              const dbShortcutsStr = JSON.stringify(sanitizedClean);
              const currentRefStr = JSON.stringify(shortcutsRef.current);
              const localShortcutsStr = (() => {
                try { return localStorage.getItem('shortcuts'); } catch { return null; }
              })();

              try {
                localStorage.setItem('shortcuts', dbShortcutsStr);
              } catch (e) {}

              deletedIdsRef.current.clear();
              shortcutsRef.current = sanitizedClean;
              setShortcuts(sanitizedClean);

              if (!layoutWillRemount && (dbShortcutsStr !== localShortcutsStr || dbShortcutsStr !== currentRefStr)) {
                syncGridFromShortcutsRef.current(sanitizedClean);
              }

              // Background upgrade: query scrape-metadata to heal low-quality icons, caching checks to avoid reload spam
              const scrapedCache: Record<string, number> = (() => {
                try { return JSON.parse(localStorage.getItem('scraped_urls_cache') || '{}'); } catch (e) { return {}; }
              })();
              const now = Date.now();
              const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

              const allAppsFlat: any[] = [];
              sanitizedClean.forEach((p: any) => {
                if (p?.type === 'app') allAppsFlat.push(p);
                if (p?.type === 'container' && Array.isArray(p.children)) {
                  p.children.forEach((c: any) => {
                    if (c?.type === 'app') allAppsFlat.push(c);
                  });
                }
              });

              const lowQualityApps = allAppsFlat.filter((p: any) => 
                p?.type === 'app' && 
                p?.url && 
                p?.url.startsWith('http') &&
                (!p.iconUrl || p.iconUrl.includes('default-globe.svg') || isMonochromeOrBlackIcon(p.iconUrl) || isJunkWikiIcon(p.iconUrl)) &&
                (!scrapedCache[p.url] || (now - scrapedCache[p.url]) > SEVEN_DAYS)
              );

              if (lowQualityApps.length > 0) {
                setTimeout(() => {
                  for (const item of lowQualityApps) {
                    scrapedCache[item.url] = Date.now();
                    try { localStorage.setItem('scraped_urls_cache', JSON.stringify(scrapedCache)); } catch(e) {}
                    const brand = getDomainBrand(item.url);
                    const titleClean = (item.title || '').split(/[-|–|—|:•·]/)[0].trim();
                    updateShortcutDynamically(item.id, { isLoading: true });
                    apiFetch('/api/scrape-metadata', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ url: item.url, query: brand || titleClean || '' })
                    })
                    .then(r => r.json())
                    .then(data => {
                      if (data && Array.isArray(data.icons) && data.icons.length > 0) {
                        const best = pickBestColouredIcon(data.icons, item.url);
                        if (best && getIconQualityScore(best, item.url) > getIconQualityScore(item.iconUrl || '', item.url)) {
                          updateShortcutDynamically(item.id, { iconUrl: best, isLoading: false });
                          return;
                        }
                      }
                      updateShortcutDynamically(item.id, { isLoading: false });
                    })
                    .catch(() => {
                      updateShortcutDynamically(item.id, { isLoading: false });
                    })
                    .finally(() => {
                      updateShortcutDynamically(item.id, { isLoading: false });
                    });
                  }
                }, 1000);
              }
            }
          } catch (e) {}
        }
        setDataLoaded(true);
      })
      .catch(err => {
        console.error(err);
        setDataLoaded(true);
      });
  }, []);



  const getMaxColumns = (size = layoutSize) => {
    if (size === 'small') return 24;
    if (size === 'large') return 12;
    return 18;
  };
  const getColumns = (size = layoutSize) => {
    if (typeof window === 'undefined') return 6;
    const w = window.innerWidth;
    if (size === 'small') {
      if (w < 480) return 8;
      if (w < 768) return 12;
      if (w < 1024) return 16;
      if (w < 1280) return 20;
      return 24;
    }
    if (size === 'large') {
      if (w < 480) return 4;
      if (w < 768) return 6;
      if (w < 1024) return 8;
      if (w < 1280) return 10;
      return 12;
    }
    // medium
    if (w < 480) return 6;
    if (w < 768) return 8;
    if (w < 1024) return 12;
    if (w < 1280) return 14;
    if (w < 1600) return 16;
    return 18;
  };

  const getCellHeight = (size = layoutSize) => {
    if (typeof window === 'undefined') return 10;
    const w = window.innerWidth;
    let padding = 32;
    if (w >= 1024) padding = 64;
    else if (w >= 640) padding = 48;
    // We divide by 8 to create a fine-grained grid (10px height scale)
    return Math.max(5, Math.floor(Math.floor((w - padding) / getColumns(size)) / 8));
  };

  const currentCols = useRef(getColumns(layoutSize));
  const gridKey = useRef(0); // Used to force-remount grid when layout size changes
  const handleRemovedEventRef = useRef<(e: any, items: any[]) => void>();

  const autoArrangeDashboardRef = useRef<() => void>();

  const [showRecycleBin, setShowRecycleBin] = useState<boolean>(() => {
    try {
      if (user?.id !== undefined && localStorage.getItem('cache_user_id') === String(user.id)) {
        return localStorage.getItem('showRecycleBin') === 'true';
      }
      return false;
    } catch (e) {
      return false;
    }
  });
  const showRecycleBinRef = useRef<boolean>(showRecycleBin);
  useEffect(() => {
    showRecycleBinRef.current = showRecycleBin;
  }, [showRecycleBin]);

  const [recycleBin, setRecycleBin] = useState<ShortcutItem[]>(() => {
    try {
      if (user?.id !== undefined && localStorage.getItem('cache_user_id') === String(user.id)) {
        const saved = localStorage.getItem('recycleBin');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch (e) {}
    return [];
  });
  const recycleBinRef = useRef<ShortcutItem[]>(recycleBin);
  useEffect(() => {
    recycleBinRef.current = recycleBin;
  }, [recycleBin]);
  const recycleBinSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [isRecycleBinModalOpen, setIsRecycleBinModalOpen] = useState(false);

  // Terminal Widgets mounted into GridStack nodes via React Portals
  const [terminalMounts, setTerminalMounts] = useState<Map<string, { el: HTMLElement; item: ShortcutItem }>>(new Map());
  const terminalMountsRef = useRef<Map<string, { el: HTMLElement; item: ShortcutItem }>>(new Map());

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{title: string, url: string}[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isAddingShortcut, setIsAddingShortcut] = useState(false);
  const [quickIconSearch, setQuickIconSearch] = useState('');
  const [searchedIcons, setSearchedIcons] = useState<string[]>([]);
  const [isSearchingIcons, setIsSearchingIcons] = useState(false);
  const [failedIconUrls, setFailedIconUrls] = useState<Set<string>>(new Set());
  const verifiedBrandCacheRef = useRef<Map<string, string[]>>(new Map());
  const scannedUrlCacheRef = useRef<Map<string, string[]>>(new Map());

  useEffect(() => {
    const term = quickIconSearch.trim();
    if (!term) {
      setSearchedIcons([]);
      setIsSearchingIcons(false);
      return;
    }

    setIsSearchingIcons(true);
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/search-icons?q=${encodeURIComponent(term)}`);
        const data = await res.json();
        if (data && Array.isArray(data.icons)) {
          setSearchedIcons(data.icons);
        } else {
          setSearchedIcons([]);
        }
      } catch (e) {
        console.error("Failed to search icons:", e);
        setSearchedIcons([]);
      } finally {
        setIsSearchingIcons(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [quickIconSearch]);

  const scanQuickIcons = async (targetUrl: string, searchQuery = '') => {
    if (!targetUrl && !searchQuery) return;
    setContextMenu(prev => ({ ...prev, isScanning: true, hasScanned: true }));
    try {
      const hasTypedQuery = Boolean(searchQuery.trim());
      const subSlug = targetUrl ? getSubdomainAppSlug(targetUrl) : '';
      const effectiveQuery = searchQuery.trim() || subSlug || (targetUrl ? getDomainBrand(targetUrl) : '');
      if (effectiveQuery) {
        const searchEndpoint = hasTypedQuery
          ? `/api/search-icons?q=${encodeURIComponent(effectiveQuery)}`
          : `/api/search-icons?q=${encodeURIComponent(effectiveQuery)}&exact=1`;
        apiFetch(searchEndpoint)
          .then(r => r.json())
          .then(data => {
            if (data && Array.isArray(data.icons) && data.icons.length > 0) {
              if (hasTypedQuery) {
                setSearchedIcons(prev => [...new Set([...prev, ...data.icons])]);
              } else {
                setContextMenu(prev => ({
                  ...prev,
                  extraIcons: [...new Set([...(prev.extraIcons || []), ...data.icons])]
                }));
              }
            }
          })
          .catch(() => {});
      }

      if (targetUrl) {
        const res = await apiFetch('/api/scrape-metadata', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: targetUrl, query: effectiveQuery })
        });
        const data = await res.json();
        if (data && Array.isArray(data.icons)) {
          const hdScraped = data.icons.filter((i: string) =>
            i &&
            i !== '/default-globe.svg' &&
            !i.includes('default-globe.svg') &&
            !i.includes('faviconkit.com') &&
            !i.toLowerCase().endsWith('.ico') &&
            !i.toLowerCase().includes('.ico?') &&
            !i.toLowerCase().includes('favicon.ico')
          );
          const mergedForCache = [...new Set([...(scannedUrlCacheRef.current.get(targetUrl) || []), ...hdScraped])];
          scannedUrlCacheRef.current.set(targetUrl, mergedForCache);

          setContextMenu(prev => ({
            ...prev,
            isScanning: false,
            hasScanned: true,
            extraIcons: [...new Set([...(prev.extraIcons || []), ...hdScraped])]
          }));
        } else {
          setContextMenu(prev => ({ ...prev, isScanning: false, hasScanned: true }));
        }
      } else {
        setContextMenu(prev => ({ ...prev, isScanning: false, hasScanned: true }));
      }
    } catch (e) {
      console.error("Failed to scan site for icons", e);
      setContextMenu(prev => ({ ...prev, isScanning: false, hasScanned: true }));
    }
  };

  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [isMouseNearBottom, setIsMouseNearBottom] = useState(false);


  const [uploadingBg, setUploadingBg] = useState(false);

  const backgroundsFetchedRef = useRef(false);
  useEffect(() => {
    if (!backgroundsFetchedRef.current || (isSettingsOpen && backgrounds.length === 0)) {
      backgroundsFetchedRef.current = true;
      apiFetch('/api/backgrounds')
        .then(res => {
          if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
            return res.json();
          }
          return [];
        })
        .then(data => {
          if (Array.isArray(data)) setBackgrounds(data);
        })
        .catch(() => {});
    }
  }, [isSettingsOpen, backgrounds.length]);

  useEffect(() => {
    if (!dataLoaded) return;
    if (activeBackground) {
      try { localStorage.setItem('activeBackground', activeBackground); } catch (e) {}
    }
    try {
      localStorage.setItem('tintColor', tintColor);
      localStorage.setItem('tintOpacity', String(tintOpacity));
      localStorage.setItem('uiOpacity', String(uiOpacity));
      localStorage.setItem('uiBlur', String(uiBlur));
    } catch (e) {}
    saveSettingsToDb({
      ...(activeBackground ? { active_background: activeBackground } : {}),
      tint_color: tintColor,
      tint_opacity: tintOpacity,
      ui_opacity: uiOpacity,
      ui_blur: uiBlur
    });
  }, [activeBackground, tintColor, tintOpacity, uiOpacity, uiBlur, dataLoaded]);

  const isVideoBackground = Boolean(
    activeBackground &&
    activeBackground !== 'none' &&
    (activeBackground.match(/\.(mp4|webm|ogg)$/i) || backgrounds.find(b => b.url === activeBackground)?.type === 'video')
  );

  useEffect(() => {
    if (!activeBackground || activeBackground === 'none') {
      clearEarlyBodyBg();
    }
  }, [activeBackground]);

  useEffect(() => {
    if (!isVideoBackground) return;
    const videoEl = bgVideoRef.current;
    if (!videoEl) return;

    if (videoEl.getAttribute('data-loaded-src') !== activeBackground) {
      videoEl.setAttribute('data-loaded-src', activeBackground);
      videoEl.load();
    }
    if (!document.hidden) {
      const playPromise = videoEl.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {});
      }
    }

    const handleVisibilityChange = () => {
      const el = bgVideoRef.current;
      if (!el) return;
      if (document.hidden) {
        el.pause();
      } else {
        const p = el.play();
        if (p !== undefined) {
          p.catch(() => {});
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeBackground, isVideoBackground]);

  const handleUploadBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const formData = new FormData();
    formData.append('file', file);
    setUploadingBg(true);
    try {
      const res = await apiFetch('/api/backgrounds', { method: 'POST', body: formData });
      if (!res.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Upload intercepted or failed');
      }
      const newBg = await res.json();
      setBackgrounds(prev => [...prev, newBg]);
      changeBackground(newBg.url);
    } catch (err) {
      // silently fail if intercepted
    } finally {
      setUploadingBg(false);
      e.target.value = '';
    }
  };

  const handleDeleteBg = async (id: string, url: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await apiFetch(`/api/backgrounds/${id}`, { method: 'DELETE' });
      setBackgrounds(prev => prev.filter(b => b.id !== id));
      if (activeBackground === url) {
        changeBackground('none');
      }
    } catch (err) {
      // silently fail if intercepted
    }
  };

  const [contextMenu, setContextMenu] = useState<{
    visible: boolean;
    x: number;
    y: number;
    shortcut: ShortcutItem | null;
    extraIcons?: string[];
    defaultBrandIcons?: string[];
    hasScanned?: boolean;
    isScanning?: boolean;
  }>({ visible: false, x: 0, y: 0, shortcut: null, extraIcons: [], defaultBrandIcons: [], hasScanned: false, isScanning: false });

  

  const [appsCatalog, setAppsCatalog] = useState<any[]>([]);

  useEffect(() => {
    if (isInputFocused || searchQuery.trim().length > 0) {
      if (appsCatalog.length === 0) {
        import('./data').then(m => {
          if (m && m.popularApps) setAppsCatalog(m.popularApps);
        }).catch(() => {});
      }
    }
  }, [isInputFocused, searchQuery, appsCatalog.length]);

  const filteredApps = useMemo(() => {
    if (!searchQuery.trim() || appsCatalog.length === 0) return [];
    return appsCatalog
      .filter(app => (app.title || '').toLowerCase().includes(searchQuery.toLowerCase()) || (app.url || '').toLowerCase().includes(searchQuery.toLowerCase()))
      .slice(0, 8);
  }, [searchQuery, appsCatalog]);

  useEffect(() => {
    if (!searchQuery.trim() || filteredApps.length > 0) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    
    const isUrl = /^https?:\/\//i.test(searchQuery) || /\.[a-z]{2,}$/i.test(searchQuery);
    if (isUrl || searchQuery.trim().length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await apiFetch(`/api/search?q=${encodeURIComponent(searchQuery)}`);
        const data = await res.json();
        setSearchResults(data.results || []);
      } catch (e) {
        console.error(e);
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery, filteredApps.length]);


  // Track mouse position to reveal bottom bar
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const threshold = 120; // Show when within 120px of bottom
      const nearBottom = (window.innerHeight - e.clientY) <= threshold;
      setIsMouseNearBottom(nearBottom);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Close Settings panel when clicking on the empty wallpaper (without blocking interaction with shortcuts or context menus)
  useEffect(() => {
    if (!isSettingsOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // Do not close settings if clicking inside settings panel, context menu, or on any shortcut/widget
      if (
        target.closest('#settings-panel') ||
        target.closest('#app-context-menu') ||
        target.closest('.grid-stack-item') ||
        target.closest('.recycle-bin-zone') ||
        target.closest('input') ||
        target.closest('button')
      ) {
        return;
      }
      setIsSettingsOpen(false);
    };

    window.addEventListener('pointerdown', handleOutsideClick);
    return () => window.removeEventListener('pointerdown', handleOutsideClick);
  }, [isSettingsOpen]);

  // Set up global shortcut removal for inline HTML onclick handlers
  useEffect(() => {
    (window as any).removeShortcut = (id: string) => {
      const event = new CustomEvent('remove-shortcut', { detail: { id } });
      window.dispatchEvent(event);
    };

    const handleRemove = (e: any) => {
      const id = String(e.detail.id);
      deletedIdsRef.current.add(id);

      const findD = (arr: ShortcutItem[], tid: string): ShortcutItem | null => {
        for (const i of arr) {
          if (String(i.id) === tid) return i;
          if (i.children) {
            const f = findD(i.children, tid);
            if (f) return f;
          }
        }
        return null;
      };

      const el = document.querySelector(`[gs-id="${id}"]`);
      let fullItem: ShortcutItem | null =
        findD(shortcutsRef.current, id) ||
        itemRegistry.current.get(id) ||
        (() => {
          try {
            return findD(JSON.parse(localStorage.getItem('shortcuts') || '[]'), id);
          } catch {
            return null;
          }
        })();

      // If removing a container with a live subGrid, snapshot its latest children so none are lost in Recycle Bin
      if (el) {
        const subGridInstance = (el as any).gridstackNode?.subGrid || (el.querySelector('.grid-stack') as any)?.gridstack;
        if (subGridInstance && subGridInstance.engine?.nodes) {
          const liveChildren: ShortcutItem[] = [];
          subGridInstance.engine.nodes.forEach((cn: any) => {
            const cid = String(cn.id || cn.el?.getAttribute('gs-id') || '');
            if (!cid || cid === 'undefined') return;
            deletedIdsRef.current.add(cid);
            const childMeta = itemRegistry.current.get(cid) || findD(shortcutsRef.current, cid);
            if (childMeta) {
              const { isLoading, ...cleanChild } = childMeta;
              liveChildren.push({
                ...cleanChild,
                x: cn.x !== undefined ? cn.x : cleanChild.x,
                y: cn.y !== undefined ? cn.y : cleanChild.y,
                w: cn.w !== undefined ? cn.w : cleanChild.w,
                h: cn.h !== undefined ? cn.h : cleanChild.h,
              });
            }
          });
          if (fullItem && fullItem.type === 'container') {
            fullItem = { ...fullItem, children: liveChildren };
          }
        }
      }

      if (fullItem && fullItem.children) {
        fullItem.children.forEach(c => deletedIdsRef.current.add(String(c.id)));
      }

      if (fullItem) {
        const { isLoading, ...cleanItem } = fullItem;
        setRecycleBin(prev => {
          if (prev.find(i => String(i.id) === String(cleanItem.id))) return prev;
          return [...prev, cleanItem as ShortcutItem];
        });
      }

      if (gridInstance.current && el) {
        const prevInit = isInitializing.current;
        isInitializing.current = true;
        try {
          let removed = false;
          if ((el as any).gridstackNode && (el as any).gridstackNode.grid) {
            (el as any).gridstackNode.grid.removeWidget(el, true);
            removed = true;
          }
          if (!removed) {
            const parentGrid = el.closest('.grid-stack');
            if (parentGrid && (parentGrid as any).gridstack) {
              (parentGrid as any).gridstack.removeWidget(el, true);
              removed = true;
            }
          }
          if (!removed) {
            gridInstance.current.removeWidget(el, true);
          }
          if (el.parentNode) {
            el.parentNode.removeChild(el);
          }
        } finally {
          isInitializing.current = prevInit;
        }
      }

      terminalMountsRef.current.delete(id);
      setTerminalMounts(new Map(terminalMountsRef.current));

      setShortcuts(prev => {
        const removeDeep = (list: ShortcutItem[]): ShortcutItem[] => {
          return list
            .filter(i => String(i.id) !== id)
            .map(i => {
              if (i.children) return { ...i, children: removeDeep(i.children) };
              return i;
            });
        };
        const updated = removeDeep(prev);
        shortcutsRef.current = updated;
        try {
          localStorage.setItem('shortcuts', JSON.stringify(updated));
        } catch (err) {}
        saveSettingsToDb({ shortcuts_json: JSON.stringify(updated) });
        setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
        return updated;
      });
    };

    window.addEventListener('remove-shortcut', handleRemove);
    return () => {
      window.removeEventListener('remove-shortcut', handleRemove);
      delete (window as any).removeShortcut;
    };
  }, []);

  // Sync Recycle Bin safely with debouncing and localStorage persistence
  useEffect(() => {
    try {
      localStorage.setItem('recycleBin', JSON.stringify(recycleBin));
    } catch (e) {}
    if (!dataLoaded) return;
    if (recycleBinSaveTimerRef.current) clearTimeout(recycleBinSaveTimerRef.current);
    recycleBinSaveTimerRef.current = setTimeout(() => {
      recycleBinSaveTimerRef.current = null;
      saveSettingsToDb({ recycle_bin_json: JSON.stringify(recycleBin) });
    }, 500);
    return () => {
      if (recycleBinSaveTimerRef.current) {
        clearTimeout(recycleBinSaveTimerRef.current);
        recycleBinSaveTimerRef.current = null;
      }
    };
  }, [recycleBin, dataLoaded]);

  // Flush any pending debounced saves immediately before reload, tab close, or sign-out
  useEffect(() => {
    const flushPendingProfileSaves = async () => {
      if (!allowSave.current) return;
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
        saveGridStateRef.current();
      }
      if (recycleBinSaveTimerRef.current) {
        clearTimeout(recycleBinSaveTimerRef.current);
        recycleBinSaveTimerRef.current = null;
        await saveSettingsToDb({ recycle_bin_json: JSON.stringify(recycleBinRef.current) }, 1);
      }
    };

    registerBeforeLogoutFlush(flushPendingProfileSaves);
    const onPageHide = () => {
      void flushPendingProfileSaves();
    };
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);

    return () => {
      registerBeforeLogoutFlush(null);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
    };
  }, []);

  // Update layout size in local storage
  useEffect(() => {
    localStorage.setItem('layoutSize', layoutSize);
    if (dataLoaded) {
      saveSettingsToDb({ layout_size: layoutSize });
    }
  }, [layoutSize, dataLoaded]);

  const isInitializing = useRef(false);
  const allowSave = useRef(false);

  const dragSettleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const releasedOnBinRef = useRef<boolean>(false);

  const startDragTracking = () => {
    isDraggingRef.current = true;
    releasedOnBinRef.current = false;
    document.body.classList.add('grid-is-dragging');
    if (dragSettleTimerRef.current) {
      clearTimeout(dragSettleTimerRef.current);
      dragSettleTimerRef.current = null;
    }
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
  };

  const wasReleasedOverRecycleBin = (): boolean => {
    const binEl = document.querySelector('.recycle-bin-zone');
    if (!binEl) return false;
    const rect = binEl.getBoundingClientRect();
    const ptr = lastDragPointerRef.current;
    if (ptr) {
      const pad = 20;
      if (
        ptr.x >= rect.left - pad &&
        ptr.x <= rect.right + pad &&
        ptr.y >= rect.top - pad &&
        ptr.y <= rect.bottom + pad
      ) {
        return true;
      }
    }
    return binEl.classList.contains('ui-droppable-hover');
  };

  const finishDragCycle = () => {
    document.body.classList.remove('container-is-dragging');
    document.body.classList.remove('grid-is-dragging');
    if (!isDraggingRef.current) return;

    if (wasReleasedOverRecycleBin()) {
      releasedOnBinRef.current = true;
    }

    if (dragSettleTimerRef.current) {
      clearTimeout(dragSettleTimerRef.current);
    }

    let settleAttempts = 0;
    const settle = () => {
      settleAttempts++;
      if (
        settleAttempts <= 5 &&
        document.querySelector('.ui-draggable-dragging, .grid-stack-item-dragging')
      ) {
        dragSettleTimerRef.current = setTimeout(settle, 60);
        return;
      }

      dragSettleTimerRef.current = null;
      isDraggingRef.current = false;
      lastDragPointerRef.current = null;
      const releasedOnBin = releasedOnBinRef.current;
      releasedOnBinRef.current = false;

      if (releasedOnBin && pendingRemovedIdsRef.current.size > 0) {
        const findD = (arr: ShortcutItem[], tid: string): ShortcutItem | null => {
          for (const i of arr) {
            if (String(i.id) === tid) return i;
            if (i.children) {
              const f = findD(i.children, tid);
              if (f) return f;
            }
          }
          return null;
        };

        const toRecycle: ShortcutItem[] = [];
        pendingRemovedIdsRef.current.forEach(rawId => {
          const stillInGrid = document.querySelector(`.grid-stack [gs-id="${rawId}"]`);
          if (!stillInGrid) {
            deletedIdsRef.current.add(rawId);
            const fullItem = findD(shortcutsRef.current, rawId) || itemRegistry.current.get(rawId);
            if (fullItem) {
              if (fullItem.children) {
                fullItem.children.forEach(c => deletedIdsRef.current.add(String(c.id)));
              }
              const { isLoading, ...cleanItem } = fullItem;
              toRecycle.push(cleanItem as ShortcutItem);
            }
          }
        });

        if (toRecycle.length > 0) {
          setRecycleBin(prev => {
            const next = [...prev];
            toRecycle.forEach(item => {
              if (!next.find(existing => String(existing.id) === String(item.id))) {
                next.push(item);
              }
            });
            return next;
          });
        }
      }

      pendingRemovedIdsRef.current.clear();
      debouncedSaveGridState(60);
    };

    dragSettleTimerRef.current = setTimeout(settle, 80);
  };

  // Explicit imperative sync helper (used ONLY when remote DB shortcuts differ on initial fetch)
  syncGridFromShortcutsRef.current = (list: ShortcutItem[]) => {
    if (!gridInstance.current) return;
    if (isDraggingRef.current) {
      setTimeout(() => syncGridFromShortcutsRef.current(list), 250);
      return;
    }
    const prevInit = isInitializing.current;
    isInitializing.current = true;
    try {
      const registerAll = (arr: ShortcutItem[]) => {
        arr.forEach(i => {
          itemRegistry.current.set(String(i.id), { ...i, id: String(i.id) });
          if (i.children) registerAll(i.children);
        });
      };
      itemRegistry.current.clear();
      registerAll(list);
      gridInstance.current.removeAll(true);
      terminalMountsRef.current.clear();
      setTerminalMounts(new Map());
      list.forEach(item => addWidgetToGrid(item));
    } finally {
      isInitializing.current = prevInit;
    }
  };

  // Initialize GridStack
  useEffect(() => {
    if (!gridContainerRef.current) return;
    isInitializing.current = true;

    currentCols.current = getColumns(layoutSize);
    gridContainerRef.current.innerHTML = '';

    const calculateMinRows = () => {
      if (typeof window === 'undefined') return 1;
      const availableHeight = window.innerHeight - 240;
      const ch = getCellHeight(layoutSize);
      return Math.max(1, Math.floor(availableHeight / ch));
    };

    gridInstance.current = GridStack.init({
      disableOneColumnMode: true,
      column: currentCols.current,
      cellHeight: getCellHeight(layoutSize),
      margin: 4,
      minRow: calculateMinRows(),
      float: true,
      animate: true,
      disableResize: false,
      acceptWidgets: (el: Element) => {
        if (!el) return false;
        // Never accept containers or anything containing a subgrid as a nested widget on the main grid
        if (
          el.classList.contains('container-grid-item') ||
          el.getAttribute('data-item-type') === 'container' ||
          el.querySelector('.grid-stack') !== null
        ) {
          return false;
        }
        return true;
      },
      removable: '.recycle-bin-zone',
      removeTimeout: 0,
      draggable: {
        cancel: '.no-drag', appendTo: 'body'
      }
    } as any, gridContainerRef.current);

    const initialShortcuts = shortcutsRef.current;

    // Ensure all items are in registry prior to mounting
    const addToRegistry = (list: ShortcutItem[]) => {
      list.forEach(i => {
        itemRegistry.current.set(String(i.id), { ...i, id: String(i.id) });
        if (i.children) addToRegistry(i.children);
      });
    };
    addToRegistry(initialShortcuts);

    // Initial load silently
    gridInstance.current.removeAll(true);
    terminalMountsRef.current.clear();
    setTerminalMounts(new Map());
    initialShortcuts.forEach(item => addWidgetToGrid(item));

    isInitializing.current = false;
    allowSave.current = dataLoaded;

    const handleGridChange = (_event?: any, items?: any[]) => {
      if (isInitializing.current) return;
      // If a container was resized, make sure its subgrid column count matches
      if (items && gridInstance.current) {
        (items as any[]).forEach(item => {
          if (item && item.subGrid) {
            let widthChanged = false;
            if (item.w !== item.subGrid.getColumn()) {
              item.subGrid.column(item.w, 'list');
              widthChanged = true;
            }
            if (widthChanged && (item.subGrid as any).updateMinSize) {
              setTimeout(() => {
                (item.subGrid as any).updateMinSize();
              }, 150);
            }
          }
        });
      }
      if (!isDraggingRef.current) {
        debouncedSaveGridState();
      }
    };

    const handleRemovedEvent = (_e: any, items: any[]) => {
      if (isInitializing.current) return;
      if (items) {
        items.forEach(node => {
          const rawId = node?.id || node?.el?.getAttribute('gs-id');
          if (rawId) {
            pendingRemovedIdsRef.current.add(String(rawId));
          }
        });
      }
      if (!isDraggingRef.current) {
        debouncedSaveGridState(100);
      }
    };
    handleRemovedEventRef.current = handleRemovedEvent;

    gridInstance.current.on('change', handleGridChange);
    gridInstance.current.on('added', handleGridChange);
    gridInstance.current.on('removed', handleRemovedEvent);

    gridInstance.current.on('dragstart', (_e: any, el: any) => {
      startDragTracking();
      if (el && (el.classList.contains('container-grid-item') || el.getAttribute('data-item-type') === 'container')) {
        document.body.classList.add('container-is-dragging');
      }
    });
    gridInstance.current.on('dragstop', () => {
      finishDragCycle();
    });
    gridInstance.current.on('resizestart', () => {
      startDragTracking();
    });
    gridInstance.current.on('resizestop', () => {
      finishDragCycle();
    });

    const trackDragPointer = (ev: MouseEvent | TouchEvent) => {
      if (!isDraggingRef.current && !document.querySelector('.ui-draggable-dragging, .grid-stack-item-dragging')) {
        return;
      }
      if ('touches' in ev && ev.touches.length > 0) {
        lastDragPointerRef.current = { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
      } else if ('changedTouches' in ev && ev.changedTouches.length > 0) {
        lastDragPointerRef.current = { x: ev.changedTouches[0].clientX, y: ev.changedTouches[0].clientY };
      } else if ('clientX' in ev) {
        lastDragPointerRef.current = { x: ev.clientX, y: ev.clientY };
      }
    };

    const handleGlobalDragEnd = (ev: MouseEvent | TouchEvent) => {
      trackDragPointer(ev);
      document.body.classList.remove('container-is-dragging');
      if (isDraggingRef.current) {
        finishDragCycle();
      }
    };

    window.addEventListener('mousemove', trackDragPointer, { passive: true });
    window.addEventListener('touchmove', trackDragPointer, { passive: true });
    window.addEventListener('mouseup', handleGlobalDragEnd);
    window.addEventListener('touchend', handleGlobalDragEnd);

    const handleResize = () => {
      allowSave.current = false;
      if (!gridInstance.current) return;
      const newCols = getColumns(layoutSize);
      const colsChanged = currentCols.current !== newCols;
      if (colsChanged) {
        currentCols.current = newCols;
        gridInstance.current.column(newCols, 'none');
        // Keep items within boundaries without rearranging entire dashboard
        gridInstance.current.engine.nodes.forEach((n: any) => {
          if ((n.x || 0) + (n.w || 1) > newCols) {
            gridInstance.current?.update(n.el, { x: Math.max(0, newCols - (n.w || 1)) });
          }
        });
      }

      const newCellHeight = getCellHeight(layoutSize);
      gridInstance.current.cellHeight(newCellHeight);

      // Also update any subgrids
      gridInstance.current.engine.nodes.forEach(node => {
        const sub = (node as any).subGrid || (node.el?.querySelector('.grid-stack') as any)?.gridstack;
        if (sub) {
          sub.cellHeight(newCellHeight);
        }
      });
    };

    let resizeTimer: NodeJS.Timeout;
    const debouncedResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        handleResize();
        setTimeout(() => { allowSave.current = true; }, 300);
      }, 150);
    };

    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('#app-context-menu')) return;
      const itemEl = target.closest('.grid-stack-item');
      if (itemEl) {
        e.preventDefault();
        const id = itemEl.getAttribute('gs-id');
        if (id) {
          const findDeep = (list: ShortcutItem[], searchId: string): ShortcutItem | null => {
            for (const i of list) {
              if (String(i.id) === String(searchId)) return i;
              if (i.children) {
                const found = findDeep(i.children, searchId);
                if (found) return found;
              }
            }
            return null;
          };
          const found = findDeep(shortcutsRef.current, id) || itemRegistry.current.get(String(id)) || null;
          if (found && found.type !== 'category') {
            const menuWidth = 270;
            const settingsEl = document.getElementById('settings-panel');
            const isSettingsExpanded = settingsEl && !settingsEl.classList.contains('translate-x-full');
            const rightEdge = isSettingsExpanded ? window.innerWidth - 390 : window.innerWidth;
            let targetX = e.clientX;
            if (targetX + menuWidth > rightEdge) {
              targetX = Math.max(10, e.clientX - menuWidth);
            }

            const cachedScraped = found.url ? (scannedUrlCacheRef.current.get(found.url) || []) : [];
            const brand = found.url ? getDomainBrand(found.url) : '';
            const subSlug = found.url ? getSubdomainAppSlug(found.url) : '';
            const isLocal = found.url ? isLocalOrSelfHostedHost(found.url) : false;
            const titleClean = (found.title || '').split(/[-|–|—|:•·]/)[0].trim();
            const singleWordTitle = titleClean && !/\s/.test(titleClean) ? titleClean : '';
            const brandKey = (subSlug || brand || (isLocal ? singleWordTitle : '') || '').toLowerCase().trim();
            const cachedBrandIcons = brandKey ? (verifiedBrandCacheRef.current.get(brandKey) || []) : [];

            setContextMenu({
              visible: true,
              x: targetX,
              y: Math.max(12, Math.min(e.clientY, window.innerHeight - 580)),
              shortcut: found,
              extraIcons: cachedScraped,
              defaultBrandIcons: cachedBrandIcons,
              hasScanned: false,
              isScanning: false
            });
            setQuickIconSearch('');
            setSearchedIcons([]);

            // Silent, instant exact-only catalog check (never fuzzy prefix matches like pleroma/plesk/plex for 'ple')
            if (found.url && found.type !== 'container' && brandKey.length >= 2 && !verifiedBrandCacheRef.current.has(brandKey)) {
              apiFetch(`/api/search-icons?q=${encodeURIComponent(brandKey)}&exact=1`)
                .then(r => r.ok ? r.json() : null)
                .then(data => {
                  const verified = (data && Array.isArray(data.icons)) ? data.icons.slice(0, 6) : [];
                  verifiedBrandCacheRef.current.set(brandKey, verified);
                  if (verified.length > 0) {
                    setContextMenu(prev =>
                      prev.visible && prev.shortcut?.id === found.id
                        ? { ...prev, defaultBrandIcons: verified }
                        : prev
                    );
                  }
                })
                .catch(() => {});
            }
          }
        }
      } else {
        setContextMenu({ visible: false, x: 0, y: 0, shortcut: null });
      }
    };

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('#app-context-menu')) {
        setContextMenu(prev => prev.visible ? { ...prev, visible: false } : prev);
      }
    };

    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('click', handleClick);
    window.addEventListener('resize', debouncedResize);
    window.addEventListener('orientationchange', debouncedResize);

    return () => {
      isInitializing.current = true;
      window.removeEventListener('mousemove', trackDragPointer);
      window.removeEventListener('touchmove', trackDragPointer);
      window.removeEventListener('mouseup', handleGlobalDragEnd);
      window.removeEventListener('touchend', handleGlobalDragEnd);
      window.removeEventListener('resize', debouncedResize);
      window.removeEventListener('orientationchange', debouncedResize);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('click', handleClick);
      if (gridInstance.current) {
        gridInstance.current.off('change', handleGridChange);
        gridInstance.current.off('added', handleGridChange);
        gridInstance.current.off('removed', handleRemovedEvent);
        gridInstance.current.destroy(false);
        gridInstance.current = null;
      }
    };
  }, [layoutSize, showRecycleBin]); // Re-init grid when layoutSize changes or recycle bin toggles

  useEffect(() => {
    if (dataLoaded) {
      allowSave.current = true;
    }
  }, [dataLoaded]);

  const saveGridState = () => {
    saveGridStateRef.current = saveGridState;

    if (!gridInstance.current || isInitializing.current || !allowSave.current) return;

    // Never snapshot GridStack mid-drag (e.g., while an item is detached between a container subGrid and main grid)
    if (isDraggingRef.current || document.querySelector('.ui-draggable-dragging, .grid-stack-item-dragging')) {
      debouncedSaveGridState(200);
      return;
    }

    const extractNodes = (grid: any): any[] => {
      if (!grid || !grid.engine || !grid.engine.nodes) return [];
      return grid.engine.nodes.map((node: any) => {
        const rawId = node.id || node.el?.getAttribute('gs-id');
        const id = rawId ? String(rawId) : undefined;
        if (!id || id === 'undefined' || node.el?.classList.contains('grid-stack-placeholder')) {
          return null;
        }
        const x = node.x !== undefined ? node.x : (node.el ? Number(node.el.getAttribute('gs-x')) : 0);
        const y = node.y !== undefined ? node.y : (node.el ? Number(node.el.getAttribute('gs-y')) : 0);
        const w = node.w !== undefined ? node.w : (node.el ? Number(node.el.getAttribute('gs-w')) : 1);
        const h = node.h !== undefined ? node.h : (node.el ? Number(node.el.getAttribute('gs-h')) : 1);
        const res: any = { id, x, y, w, h };
        const subGridInstance = node.subGrid || node.el?.querySelector('.grid-stack')?.gridstack;
        if (subGridInstance) {
          res.children = extractNodes(subGridInstance).filter(Boolean);
        }
        return res;
      }).filter(Boolean);
    };

    const items = extractNodes(gridInstance.current);
    if (!items || items.length === 0) return;

    const findDeep = (list: ShortcutItem[], searchId: string): ShortcutItem | null => {
      for (const i of list) {
        if (String(i.id) === searchId) return i;
        if (i.children) {
          const found = findDeep(i.children, searchId);
          if (found) return found;
        }
      }
      return null;
    };

    const safeFind = (searchId: string) => {
      const strId = String(searchId);
      if (itemRegistry.current.has(strId)) {
        return itemRegistry.current.get(strId);
      }
      for (const [k, v] of itemRegistry.current.entries()) {
        if (String(k) === strId || String(v?.id) === strId) return v;
      }
      let found = findDeep(shortcutsRef.current, strId);
      if (!found) {
        try {
          found = findDeep(JSON.parse(localStorage.getItem('shortcuts') || '[]'), strId);
        } catch (e) {}
      }
      return found;
    };

    // Recursive map to preserve children and metadata
    const mapItem = (item: any): ShortcutItem | null => {
      const rawId = item.id || item.content?.match(/gs-id="([^"]+)"/)?.[1] || item.el?.getAttribute('gs-id');
      const id = rawId ? String(rawId) : null;
      if (!id || deletedIdsRef.current.has(id)) return null;
      const existing = safeFind(id);
      if (!existing) return null;

      const hasExtractedChildren = Array.isArray(item.children);
      const mappedChildren = hasExtractedChildren
        ? (item.children.map(mapItem).filter(Boolean) as ShortcutItem[])
        : undefined;

      const { el, subGrid, subGridOpts, content, isLoading, ...restExisting } = existing as any;
      const preservedChildren = hasExtractedChildren
        ? (mappedChildren && mappedChildren.length > 0 ? mappedChildren : undefined)
        : restExisting.children;

      return {
        ...restExisting,
        id: String(existing.id || id),
        x: item.x !== undefined ? item.x : restExisting.x,
        y: item.y !== undefined ? item.y : restExisting.y,
        w: item.w !== undefined ? item.w : restExisting.w,
        h: item.h !== undefined ? item.h : restExisting.h,
        children: preservedChildren
      };
    };

    const updated = items.map(mapItem).filter(Boolean) as ShortcutItem[];
    if (updated.length === 0) return;

    // Zero Unintended Data Loss Guard:
    // Rescue any shortcut or container from shortcutsRef.current that was NOT explicitly deleted
    // (e.g., if GridStack dropped an item in a dead zone during dragOut between containers).
    const collectPresentIds = (list: ShortcutItem[], out = new Set<string>()): Set<string> => {
      for (const item of list) {
        out.add(String(item.id));
        if (item.children) collectPresentIds(item.children, out);
      }
      return out;
    };
    const presentIds = collectPresentIds(updated);

    const prevList = shortcutsRef.current || [];
    for (const prevItem of prevList) {
      const prevId = String(prevItem.id);
      if (!presentIds.has(prevId) && !deletedIdsRef.current.has(prevId)) {
        const { isLoading, ...cleanPrev } = prevItem;
        const rescuedChildren = cleanPrev.children
          ? cleanPrev.children
              .filter(c => !presentIds.has(String(c.id)) && !deletedIdsRef.current.has(String(c.id)))
              .map(({ isLoading: _l, ...restC }) => restC as ShortcutItem)
          : undefined;
        const rescuedItem: ShortcutItem = {
          ...(cleanPrev as ShortcutItem),
          children: rescuedChildren && rescuedChildren.length > 0 ? rescuedChildren : undefined
        };
        updated.push(rescuedItem);
        presentIds.add(prevId);
        if (rescuedItem.children) {
          rescuedItem.children.forEach(c => presentIds.add(String(c.id)));
        }
        if (gridInstance.current && !document.querySelector(`.grid-stack [gs-id="${prevId}"]`)) {
          const prevInit = isInitializing.current;
          isInitializing.current = true;
          try {
            addWidgetToGrid(rescuedItem);
          } finally {
            isInitializing.current = prevInit;
          }
        }
      } else if (prevItem.type === 'container' && Array.isArray(prevItem.children)) {
        // Container exists, verify none of its children vanished without moving elsewhere or being deleted
        for (const prevChild of prevItem.children) {
          const childId = String(prevChild.id);
          if (!presentIds.has(childId) && !deletedIdsRef.current.has(childId)) {
            const { isLoading, ...cleanChild } = prevChild;
            const rescuedChild = cleanChild as ShortcutItem;
            const targetContainer = updated.find(u => String(u.id) === prevId && u.type === 'container');
            if (targetContainer) {
              targetContainer.children = [...(targetContainer.children || []), rescuedChild];
              presentIds.add(childId);
              const containerEl = document.querySelector(`[gs-id="${prevId}"]`);
              const targetSubGrid = (containerEl as any)?.gridstackNode?.subGrid || (containerEl?.querySelector('.grid-stack') as any)?.gridstack;
              if (targetSubGrid && !document.querySelector(`.grid-stack [gs-id="${childId}"]`)) {
                const prevInit = isInitializing.current;
                isInitializing.current = true;
                try {
                  addWidgetToGrid(rescuedChild, targetSubGrid);
                  targetSubGrid.updateMinSize?.();
                } finally {
                  isInitializing.current = prevInit;
                }
              }
            } else {
              updated.push(rescuedChild);
              presentIds.add(childId);
              if (gridInstance.current && !document.querySelector(`.grid-stack [gs-id="${childId}"]`)) {
                const prevInit = isInitializing.current;
                isInitializing.current = true;
                try {
                  addWidgetToGrid(rescuedChild);
                } finally {
                  isInitializing.current = prevInit;
                }
              }
            }
          }
        }
      }
    }

    // Keep itemRegistry up to date with the latest tree structure
    const refreshRegistry = (list: ShortcutItem[]) => {
      list.forEach(i => {
        itemRegistry.current.set(String(i.id), { ...i, id: String(i.id) });
        if (i.children) refreshRegistry(i.children);
      });
    };
    refreshRegistry(updated);

    shortcutsRef.current = updated;
    try {
      localStorage.setItem('shortcuts', JSON.stringify(updated));
    } catch (e) {}

    saveSettingsToDb({ shortcuts_json: JSON.stringify(updated) });
    setShortcuts(updated);
  };
  saveGridStateRef.current = saveGridState;

  const addWidgetToGrid = (item: ShortcutItem, targetGrid?: any) => {
    const grid = targetGrid || gridInstance.current;
    if (!grid) return;
    
    itemRegistry.current.set(String(item.id), { ...item, id: String(item.id) });
    
    let htmlContent = '';
    const isSmall = layoutSize === 'small';
    const isLarge = layoutSize === 'large';
    const paddingClass = isSmall ? 'p-1 pb-2' : isLarge ? 'p-3' : 'p-2';
    const textMarginClass = isSmall ? 'mt-0 mb-0.5' : isLarge ? 'mt-2' : 'mt-1';
    const titleStyle = isSmall ? 'font-size: 0.6rem; line-height: 0.8rem;' : isLarge ? 'font-size: clamp(0.75rem, 2.5vw, 0.9rem);' : 'font-size: clamp(0.65rem, 2vw, 0.75rem);';
    const iconWrapperClass = isSmall ? 'mt-0 p-0' : isLarge ? 'mt-2 p-1' : 'mt-1 p-1';
    const containerPt = isSmall ? 'pt-0' : 'pt-1';
    const containerPb = isSmall ? 'pb-0' : isLarge ? 'pb-0' : 'pb-1';

    if (item.type === 'category') {
      htmlContent = `
        <div class="grid-stack-item-content relative group flex flex-col justify-end pb-2 border-b-2 border-neutral-800/60 hover:border-neutral-600 transition-colors cursor-grab active:cursor-grabbing">
          <h2 class="text-xl font-bold text-neutral-300 px-2 tracking-wide pointer-events-none">${item.title}</h2>
          <button class="no-drag absolute top-2 right-2 p-1.5 bg-red-500/80 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity z-20 hover:bg-red-500" onclick="window.removeShortcut('${item.id}')" title="Remove category">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
          </button>
        </div>
      `;
    } else if (item.type === 'container') {
      htmlContent = `
        <div class="grid-stack-item-content relative group dynamic-ui-bg border border-neutral-800/80 rounded-2xl shadow-lg flex flex-col ${containerPt} ${containerPb} px-1 ">
          <div class="flex justify-between items-center px-2 pb-1 border-b border-neutral-800/50 mb-0 pointer-events-none">
            <h3 class="font-semibold text-neutral-300 text-sm">${item.title}</h3>
            <button class="no-drag pointer-events-auto absolute top-2 right-2 p-1 bg-neutral-800 text-neutral-400 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity z-20 hover:bg-red-500 hover:text-white" onclick="window.removeShortcut('${item.id}')" title="Remove container">
              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </div>
          <div class="grid-stack flex-1 mt-1 px-0 overflow-visible w-full"></div>
        </div>
      `;
    } else if (item.type === 'widget' || item.widgetType === 'terminal') {
      const defaultW = isSmall ? 8 : isLarge ? 5 : 6;
      const defaultH = 24;

      const opts: any = {
        id: item.id,
        w: item.w || defaultW,
        h: item.h || defaultH,
        minW: 3,
        minH: 12,
        noResize: false,
      };
      if (item.x !== undefined) opts.x = item.x;
      if (item.y !== undefined) opts.y = item.y;

      const wrapper = document.createElement('div');
      wrapper.className = 'grid-stack-item terminal-widget-grid-item widget-grid-item';
      wrapper.setAttribute('gs-id', item.id);
      wrapper.setAttribute('data-item-type', 'widget');
      if (item.x !== undefined) wrapper.setAttribute('gs-x', String(item.x));
      if (item.y !== undefined) wrapper.setAttribute('gs-y', String(item.y));
      if (opts.w !== undefined) wrapper.setAttribute('gs-w', String(opts.w));
      if (opts.h !== undefined) wrapper.setAttribute('gs-h', String(opts.h));

      const mountContainer = document.createElement('div');
      mountContainer.className = 'grid-stack-item-content terminal-mount-point w-full h-full';
      wrapper.appendChild(mountContainer);

      if (!targetGrid) {
        gridContainerRef.current.appendChild(wrapper);
      } else {
        targetGrid.el.appendChild(wrapper);
      }

      grid.makeWidget(wrapper, opts);

      terminalMountsRef.current.set(item.id, { el: mountContainer, item });
      setTerminalMounts(new Map(terminalMountsRef.current));
      return;
    } else {
      const defaultIcon = '/default-globe.svg';
      const domain = (() => { try { return new URL(item.url).hostname; } catch { return ''; } })();
      const actualDomain = (() => { try { return getActualDomain(item.url); } catch { return ''; } })();
      const primaryIcon = item.iconUrl || (actualDomain ? `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${actualDomain}&size=128` : (domain ? `https://icon.horse/icon/${domain}` : defaultIcon));
      const iconUrl = primaryIcon;
      
      const onloadAttr = `onload="if(this.naturalWidth > 0 && this.naturalWidth <= 1 && this.naturalHeight <= 1) { this.onerror=null; this.src='${defaultIcon}'; }"`;
      const onerrorAttr = `onerror="this.onerror=null; this.src='${defaultIcon}';"`;

      const busyIndicatorHtml = item.isLoading ? `
        <div class="busy-indicator absolute top-1 right-1 z-20 flex items-center justify-center w-4 h-4 rounded-full bg-neutral-900/90 border border-neutral-700/80 shadow-md pointer-events-none transition-all duration-200">
          <svg class="animate-spin w-2.5 h-2.5 text-blue-400" viewBox="0 0 24 24" fill="none">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
          </svg>
        </div>
      ` : '';

      const trimmedBadge = (item.badgeText || '').trim();
      const badgeHtml = trimmedBadge
        ? `<span class="icon-badge absolute z-20 uppercase truncate pointer-events-none select-none" style="${getIconBadgeStyle(layoutSize)}">${escapeHtml(trimmedBadge)}</span>`
        : '';

      htmlContent = `
        <div class="grid-stack-item-content relative group flex flex-col items-center justify-center cursor-grab active:cursor-grabbing transition-transform duration-300 hover:scale-105 hover:bg-neutral-800/30 rounded-2xl"
             onclick="if(!this.parentElement.classList.contains('ui-draggable-dragging') && !this.parentElement.classList.contains('grid-stack-item-dragging')) window.open('${item.url}', '_blank')">

          <div class="pointer-events-none w-full h-full flex flex-col items-center justify-between ${paddingClass}">
            <div class="flex-1 w-full min-h-0 flex items-center justify-center ${iconWrapperClass}">
              <div style="height: 100%; aspect-ratio: 1/1; ${item.iconBackground === 'white' ? 'background-color: white;' : item.iconBackground === 'black' ? 'background-color: black;' : ''}" class="relative flex items-center justify-center rounded-xl ${(item.iconBackground === 'white' || item.iconBackground === 'black') ? 'p-2' : ''} shadow-sm drop-shadow-md hover:drop-shadow-xl transition-all duration-300">
                <img src="${iconUrl}" ${onloadAttr} ${onerrorAttr} alt="${item.title}" draggable="false" style="width: 100%; height: 100%; object-fit: contain; ${item.invertIcon ? 'filter: invert(1);' : ''}" class="rounded-lg" />
                ${busyIndicatorHtml}
                ${badgeHtml}
              </div>
            </div>
            <span style="${titleStyle}" class="font-medium text-neutral-300 truncate w-full text-center px-0.5 ${textMarginClass} tracking-wide drop-shadow-sm opacity-90 group-hover:opacity-100 transition-opacity">
              ${item.title}
            </span>
          </div>

          
        </div>
      `;
    }

    const opts: any = {
      id: item.id,
      w: item.w || 1,
      h: item.h || 1,
      noResize: item.type !== 'container',
    };
    if (item.type === 'container') {
      // opts.sizeToContent = true; // disabled because it conflicts with our manual updateMinSize calculation
    }
    
    if (item.x !== undefined) opts.x = item.x;
    if (item.y !== undefined) opts.y = item.y;

    // Create DOM element manually
    const wrapper = document.createElement('div');
    const typeClass = item.type === 'container'
      ? 'container-grid-item'
      : item.type === 'category'
        ? 'category-grid-item'
        : 'app-shortcut-grid-item';

    wrapper.className = `grid-stack-item ${typeClass}`;
    wrapper.setAttribute('gs-id', item.id); // Explicitly bind ID for context menu!
    wrapper.setAttribute('data-item-type', item.type || 'app');
    if (item.x !== undefined) wrapper.setAttribute('gs-x', String(item.x));
    if (item.y !== undefined) wrapper.setAttribute('gs-y', String(item.y));
    if (item.w !== undefined) wrapper.setAttribute('gs-w', String(item.w));
    if (item.h !== undefined) wrapper.setAttribute('gs-h', String(item.h));
    wrapper.innerHTML = htmlContent;
    
    // Append to grid container directly
    if (!targetGrid) {
      gridContainerRef.current.appendChild(wrapper);
    } else {
      targetGrid.el.appendChild(wrapper);
    }
    
    const el = grid.makeWidget(wrapper, opts);
      
      if (item.type === 'container') {
        const subGridEl = el.querySelector('.grid-stack') as HTMLElement;
        if (subGridEl) {
          const subGrid = GridStack.addGrid(subGridEl, {
            disableOneColumnMode: true,
            cellHeight: getCellHeight(layoutSize),
            margin: 0,
            column: item.w || 4,
            acceptWidgets: (el: Element) => {
              if (!el) return false;
              // Never accept containers, categories, widgets, or any element that contains a subgrid
              if (
                el.classList.contains('container-grid-item') ||
                el.classList.contains('terminal-widget-grid-item') ||
                el.classList.contains('widget-grid-item') ||
                el.classList.contains('category-grid-item') ||
                el.getAttribute('data-item-type') === 'container' ||
                el.getAttribute('data-item-type') === 'widget' ||
                el.getAttribute('data-item-type') === 'category' ||
                el.querySelector('.grid-stack') !== null
              ) {
                return false;
              }
              // Only accept app shortcuts
              return el.classList.contains('app-shortcut-grid-item') || el.getAttribute('data-item-type') === 'app';
            },
            dragOut: true,
            float: false,
            removable: '.recycle-bin-zone',
            removeTimeout: 0,
            disableResize: true,
            draggable: { appendTo: 'body', cancel: '.no-drag' }
          } as any);
          
          if ((el as any).gridstackNode) {
            (el as any).gridstackNode.subGrid = subGrid;
          }
          (subGrid as any)._autoColumn = true;
          
          if (item.children) {
            item.children.forEach(child => addWidgetToGrid(child, subGrid));
          }

          let isUpdatingMinSize = false;
          const updateMinSize = () => {
            if (!subGrid.engine || isUpdatingMinSize) return;
            if (document.body.classList.contains('container-is-dragging')) return;
            isUpdatingMinSize = true;
            try {
              const nodes = subGrid.engine.nodes;
              
              let extra = layoutSize === 'small' ? 4 : layoutSize === 'large' ? 3 : 4;
              let requiredH = 8 + extra;
              if (nodes.length > 0) {
                let maxBottom = 0;
                nodes.forEach((n: any) => {
                  const snappedY = Math.round((n.y || 0) / 8) * 8;
                  const bottom = snappedY + (n.h || 1);
                  if (bottom > maxBottom) maxBottom = bottom;
                });
                requiredH = maxBottom + extra;
              }
              
              const node = el.gridstackNode;
              if (node && node.h !== requiredH) {
                 grid.update(el, { w: node.w, h: requiredH, minW: 1, minH: requiredH });
              }
            } finally {
              isUpdatingMinSize = false;
            }
          };

          subGrid.on('dragstart', () => {
            startDragTracking();
            if (subGridEl) {
              const parentContainer = subGridEl.closest('.grid-stack-item');
              if (parentContainer) {
                parentContainer.classList.add('subgrid-is-dragging');
                (parentContainer as HTMLElement).style.zIndex = '99999';
              }
            }
          });
          subGrid.on('dragstop', () => {
            if (subGridEl) {
              const parentContainer = subGridEl.closest('.grid-stack-item');
              if (parentContainer) {
                parentContainer.classList.remove('subgrid-is-dragging');
                (parentContainer as HTMLElement).style.zIndex = '';
              }
            }
            finishDragCycle();
          });
          subGrid.on('added', () => {
            if (isInitializing.current) return;
            updateMinSize();
            if (!isDraggingRef.current) {
              debouncedSaveGridState(100);
            }
          });
          subGrid.on('removed', (e, items) => {
            if (isInitializing.current) return;
            updateMinSize();
            if (items) {
              handleRemovedEventRef.current?.(e, items);
            }
            if (!isDraggingRef.current) {
              debouncedSaveGridState(100);
            }
          });
          subGrid.on('change', () => {
            if (isInitializing.current) return;
            updateMinSize();
            if (!isDraggingRef.current) {
              debouncedSaveGridState(100);
            }
          });
          (subGrid as any).updateMinSize = updateMinSize;
          setTimeout(() => updateMinSize(), 50);
        }
      }
  };

  const handleAddShortcut = (app: {title: string, url: string, iconUrl?: string}) => {
    if (!gridInstance.current) return;

    const resolvedIcon = app.iconUrl || getFaviconUrl(app.url);
    const resolvedTitle = app.title || getDomainBrand(app.url) || 'App';
    const needsScrape = !!(app.url && app.url.startsWith('http'));
    const newItem: ShortcutItem = {
      id: Math.random().toString(36).substring(2, 9),
      type: 'app',
      title: resolvedTitle,
      url: app.url,
      iconUrl: resolvedIcon,
      isLoading: needsScrape,
      w: 1,
      h: 8,
    };

    deletedIdsRef.current.delete(String(newItem.id));
    itemRegistry.current.set(String(newItem.id), newItem);
    addWidgetToGrid(newItem);

    setShortcuts(prev => {
      const updated = [...prev, newItem];
      shortcutsRef.current = updated;
      try {
        localStorage.setItem('shortcuts', JSON.stringify(updated));
      } catch (e) {}
      saveSettingsToDb({ shortcuts_json: JSON.stringify(updated) });
      return updated;
    });

    setSearchQuery('');

    // Background metadata check to enhance shortcut with high-res SVG or official brand logo from actual domain
    if (needsScrape) {
      setTimeout(() => updateShortcutDynamically(newItem.id, { isLoading: false }), 20000);
      apiFetch('/api/scrape-metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: app.url, query: resolvedTitle })
      })
      .then(res => res.json())
      .then(data => {
        if (data && Array.isArray(data.icons) && data.icons.length > 0) {
          const bestIcon = pickBestColouredIcon(data.icons, app.url);
          if (bestIcon && bestIcon !== '/default-globe.svg' && !isMonochromeOrBlackIcon(bestIcon)) {
            updateShortcutDynamically(newItem.id, {
              iconUrl: bestIcon,
              isLoading: false,
              ...((!app.title || app.title.toLowerCase().includes('ibs')) && data.title ? { title: data.title } : {})
            });
            return;
          }
        }
        updateShortcutDynamically(newItem.id, { isLoading: false });
      })
      .catch(() => {
        updateShortcutDynamically(newItem.id, { isLoading: false });
      })
      .finally(() => {
        updateShortcutDynamically(newItem.id, { isLoading: false });
      });
    }

    debouncedSaveGridState(100);
  };

  const addContainerToGrid = (title: string) => {
    if (!title.trim() || !gridInstance.current) return;
    const newItem: ShortcutItem = {
      id: Math.random().toString(36).substring(2, 9),
      type: 'container',
      title: title.trim(),
      url: '#',
      w: 1, // 1 app wide
      h: 8 + (layoutSize === 'small' ? 4 : layoutSize === 'large' ? 3 : 4), // 8 for 1 app + extra for padding
    };

    deletedIdsRef.current.delete(String(newItem.id));
    itemRegistry.current.set(String(newItem.id), newItem);
    addWidgetToGrid(newItem);

    setShortcuts(prev => {
      const updated = [...prev, newItem];
      shortcutsRef.current = updated;
      try {
        localStorage.setItem('shortcuts', JSON.stringify(updated));
      } catch (e) {}
      saveSettingsToDb({ shortcuts_json: JSON.stringify(updated) });
      return updated;
    });

    setNewCategoryName('');
    debouncedSaveGridState(100);
  };

  const addTerminalWidget = (customTitle = 'Terminal') => {
    if (!gridInstance.current) return;
    const isSmall = layoutSize === 'small';
    const isLarge = layoutSize === 'large';
    const defaultW = isSmall ? 8 : isLarge ? 5 : 6;
    const defaultH = 24;

    const newItem: ShortcutItem = {
      id: 'terminal_' + Math.random().toString(36).substring(2, 9),
      type: 'widget',
      widgetType: 'terminal',
      title: customTitle,
      url: '#',
      w: defaultW,
      h: defaultH,
      widgetConfig: {
        transparent: true,
        opacity: 70,
        blur: 16
      }
    };

    deletedIdsRef.current.delete(String(newItem.id));
    itemRegistry.current.set(String(newItem.id), newItem);
    addWidgetToGrid(newItem);

    setShortcuts(prev => {
      const updated = [...prev, newItem];
      shortcutsRef.current = updated;
      try {
        localStorage.setItem('shortcuts', JSON.stringify(updated));
      } catch (e) {}
      saveSettingsToDb({ shortcuts_json: JSON.stringify(updated) });
      return updated;
    });

    debouncedSaveGridState(100);
  };

  const updateWidgetConfig = (id: string, newConfig: Record<string, any>) => {
    updateShortcutDynamically(id, { widgetConfig: newConfig });
  };

  const autoArrangeDashboard = () => {
    if (!gridInstance.current) return;
    const grid = gridInstance.current;
    const cols = currentCols.current;
    const allRootNodes = (grid.engine?.nodes || []).slice();
    if (allRootNodes.length === 0) return;

    // Filter to only nodes that are currently in the DOM
    const rootNodes = allRootNodes.filter(node => node && node.el && document.body.contains(node.el));
    if (rootNodes.length === 0) return;

    // Sort nodes primarily by visual order (top-to-bottom, then left-to-right)
    rootNodes.sort((a, b) => {
      const aY = a.y !== undefined ? a.y : 0;
      const bY = b.y !== undefined ? b.y : 0;
      const aX = a.x !== undefined ? a.x : 0;
      const bX = b.x !== undefined ? b.x : 0;
      if (Math.abs(aY - bY) > 2) return aY - bY;
      return aX - bX;
    });

    const itemsToPack: {
      node: any;
      el: HTMLElement;
      id: string;
      itemType: string;
      w: number;
      h: number;
    }[] = [];

    // Height padding according to STRICT user rule 1:
    const extra = layoutSize === 'small' ? 4 : layoutSize === 'large' ? 3 : 4;

    for (const node of rootNodes) {
      const el = node.el;
      const id = node.id || el?.getAttribute('gs-id');
      const registered = (id ? itemRegistry.current.get(String(id)) : null) || shortcutsRef.current.find(s => String(s.id) === String(id));
      const itemType = registered?.type || (node.subGrid ? 'container' : 'app');

      if (itemType === 'category') {
        itemsToPack.push({
          node,
          el,
          id,
          itemType,
          w: cols,
          h: layoutSize === 'small' ? 3 : 4
        });
        continue;
      }

      if (itemType === 'container' && node.subGrid) {
        const subGrid = node.subGrid;
        const allChildNodes = (subGrid.engine?.nodes || []).slice();
        const childNodes = allChildNodes.filter(cn => cn && cn.el && document.body.contains(cn.el));
        const childCount = childNodes.length;

        // Determine optimal container width 'targetW':
        let targetW: number;
        if (childCount === 0) {
          targetW = Math.min(2, cols);
        } else if (childCount <= cols) {
          // Can fit in a single clean row
          targetW = Math.max(2, Math.min(childCount, cols));
        } else {
          // Wraps across multiple rows: choose an appealing divisor
          if (childCount >= 6 && cols >= 4 && childCount % 4 === 0) {
            targetW = 4;
          } else if (childCount >= 6 && cols >= 3 && childCount % 3 === 0) {
            targetW = 3;
          } else {
            targetW = cols;
          }
        }
        targetW = Math.max(1, Math.min(targetW, cols));

        // Update subgrid column count
        subGrid.column(targetW, 'list');

        // Order children visually
        childNodes.sort((a, b) => {
          const aY = a.y !== undefined ? a.y : 0;
          const bY = b.y !== undefined ? b.y : 0;
          const aX = a.x !== undefined ? a.x : 0;
          const bX = b.x !== undefined ? b.x : 0;
          if (Math.abs(aY - bY) > 2) return aY - bY;
          return aX - bX;
        });

        // Batch update children inside subgrid
        if (typeof (subGrid as any).batchUpdate === 'function') {
          (subGrid as any).batchUpdate();
        }
        childNodes.forEach((childNode, idx) => {
          const cx = idx % targetW;
          const cy = Math.floor(idx / targetW) * 8; // Snap to 8-unit vertical scale
          subGrid.update(childNode.el, { x: cx, y: cy, w: 1, h: 8 });
        });
        if (typeof (subGrid as any).commit === 'function') {
          (subGrid as any).commit();
        }

        // Calculate required container height adhering to Rule 1 formula
        const totalRows = Math.ceil(childCount / targetW) || 1;
        const maxBottom = totalRows * 8;
        const requiredH = maxBottom + extra;

        itemsToPack.push({
          node,
          el,
          id,
          itemType,
          w: targetW,
          h: requiredH
        });
        continue;
      }

      if (itemType === 'widget' || registered?.widgetType === 'terminal') {
        const defaultW = layoutSize === 'small' ? 8 : layoutSize === 'large' ? 5 : 6;
        const widgetW = Math.max(1, Math.min(node.w || defaultW, cols));
        const widgetH = Math.max(12, node.h || 24);
        itemsToPack.push({
          node,
          el,
          id,
          itemType,
          w: widgetW,
          h: widgetH
        });
        continue;
      }

      // Default standalone app on root grid
      itemsToPack.push({
        node,
        el,
        id,
        itemType,
        w: 1,
        h: 8
      });
    }

    // 2D Bin Packing onto root grid with 'cols' columns
    const gridOccupied: boolean[][] = [];

    const isCellOccupied = (x: number, y: number): boolean => {
      if (x < 0 || x >= cols || y < 0) return true;
      if (!gridOccupied[y]) return false;
      return !!gridOccupied[y][x];
    };

    const canPlace = (x: number, y: number, w: number, h: number): boolean => {
      if (x + w > cols) return false;
      for (let r = 0; r < h; r++) {
        for (let c = 0; c < w; c++) {
          if (isCellOccupied(x + c, y + r)) {
            return false;
          }
        }
      }
      return true;
    };

    const markOccupied = (x: number, y: number, w: number, h: number) => {
      for (let r = 0; r < h; r++) {
        const row = y + r;
        if (!gridOccupied[row]) {
          gridOccupied[row] = [];
        }
        for (let c = 0; c < w; c++) {
          gridOccupied[row][x + c] = true;
        }
      }
    };

    const plannedPlacements: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];

    for (const item of itemsToPack) {
      const itemW = Math.min(item.w, cols);
      const itemH = item.h;

      let placed = false;
      for (let y = 0; !placed && y < 10000; y++) {
        if (item.itemType === 'category') {
          // Category header spans full width
          let rowFree = true;
          for (let c = 0; c < cols; c++) {
            if (isCellOccupied(c, y)) {
              rowFree = false;
              break;
            }
          }
          if (rowFree && canPlace(0, y, cols, itemH)) {
            markOccupied(0, y, cols, itemH);
            plannedPlacements.push({ el: item.el, x: 0, y, w: cols, h: itemH });
            placed = true;
            break;
          }
          continue;
        }

        for (let x = 0; x <= cols - itemW; x++) {
          if (canPlace(x, y, itemW, itemH)) {
            markOccupied(x, y, itemW, itemH);
            plannedPlacements.push({ el: item.el, x, y, w: itemW, h: itemH });
            placed = true;
            break;
          }
        }
      }
    }

    // Apply placements with batchUpdate
    if (typeof (grid as any).batchUpdate === 'function') {
      (grid as any).batchUpdate();
    }
    plannedPlacements.forEach(({ el, x, y, w, h }) => {
      grid.update(el, { x, y, w, h, minW: 1, minH: h });
    });
    if (typeof (grid as any).commit === 'function') {
      (grid as any).commit();
    }

    // Re-trigger updateMinSize on all subgrids
    rootNodes.forEach(node => {
      if (node.subGrid && typeof (node.subGrid as any).updateMinSize === 'function') {
        (node.subGrid as any).updateMinSize();
      }
    });

    setTimeout(() => {
      saveGridState();
    }, 150);
  };

  autoArrangeDashboardRef.current = autoArrangeDashboard;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const listLength = filteredApps.length > 0 ? filteredApps.length : searchResults.length;
    
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => Math.min(prev + 1, listLength - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredApps.length > 0) {
        handleAddShortcut(filteredApps[highlightedIndex]);
      } else if (searchResults.length > 0) {
        handleAddShortcut({ title: searchResults[highlightedIndex].title, url: searchResults[highlightedIndex].url, iconUrl: getFaviconUrl(searchResults[highlightedIndex].url) });
      } else if (searchQuery.trim().length > 0 && searchQuery.includes('.')) {
        const query = searchQuery.trim();
        const formattedUrl = /^https?:\/\//i.test(query) ? query : 'https://' + query;
        
        setIsInputFocused(false);
        setSearchQuery('');

        const newId = 'shortcut_' + Date.now();
        const fallbackDomain = (() => { try { return new URL(formattedUrl).hostname; } catch { return formattedUrl; } })();
        const initialIcon = getFaviconUrl(formattedUrl);
        
        const newItem = {
          id: newId,
          type: 'app' as const,
          title: getDomainBrand(formattedUrl) || fallbackDomain,
          url: formattedUrl,
          iconUrl: initialIcon,
          isLoading: true,
          w: 1, h: 8
        };

        // Instantly add it
        deletedIdsRef.current.delete(String(newItem.id));
        itemRegistry.current.set(String(newItem.id), newItem);
        addWidgetToGrid(newItem);
        setShortcuts(prev => {
          const updated = [...prev, newItem];
          shortcutsRef.current = updated;
          try {
            localStorage.setItem('shortcuts', JSON.stringify(updated));
          } catch (e) {}
          saveSettingsToDb({ shortcuts_json: JSON.stringify(updated) });
          return updated;
        });
        debouncedSaveGridState(100);

        // Fetch metadata in the background
        setTimeout(() => updateShortcutDynamically(newId, { isLoading: false }), 20000);
        const brandQuery = getDomainBrand(formattedUrl) || '';
        apiFetch('/api/scrape-metadata', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: formattedUrl, query: brandQuery })
        })
        .then(res => res.json())
        .then(data => {
          let chosenIcon = (data.icons && data.icons.length > 0) ? pickBestColouredIcon(data.icons, formattedUrl) : initialIcon;
          let updatedTitle = (data.title && data.title.trim() && data.title !== 'error') ? data.title.trim() : (getDomainBrand(formattedUrl) || fallbackDomain);
          
          updateShortcutDynamically(newId, {
             title: updatedTitle,
             iconUrl: chosenIcon,
             isLoading: false
          });
        })
        .catch(err => {
          console.error("Failed to add custom shortcut", err);
          updateShortcutDynamically(newId, { isLoading: false });
        })
        .finally(() => {
          updateShortcutDynamically(newId, { isLoading: false });
        });
      }
    } else if (e.key === 'Escape') {
      setIsInputFocused(false);
    }
  };

  return (
    <div className={`min-h-screen font-sans text-neutral-100 selection:bg-blue-500/30 overflow-x-hidden relative ${activeBackground && activeBackground !== 'none' ? '' : 'bg-neutral-950'}`}>
      <style>{`
        .dynamic-ui-bg {
          background-color: rgba(23, 23, 23, ${uiOpacity / 100}) !important;
          backdrop-filter: ${uiBlur > 0 ? `blur(${uiBlur}px)` : 'none'} !important;
          -webkit-backdrop-filter: ${uiBlur > 0 ? `blur(${uiBlur}px)` : 'none'} !important;
        }
        .dynamic-header-bg {
          background-color: rgba(0, 0, 0, ${(uiOpacity / 100) * 0.3}) !important;
          backdrop-filter: ${uiBlur > 0 ? `blur(${uiBlur}px)` : 'none'} !important;
          -webkit-backdrop-filter: ${uiBlur > 0 ? `blur(${uiBlur}px)` : 'none'} !important;
        }
        .grid-stack-item.ui-draggable-dragging, .grid-stack-item.grid-stack-item-dragging {
          z-index: 99999 !important;
        }
        body.container-is-dragging .grid-stack-item .grid-stack {
          pointer-events: none !important;
        }
      `}</style>

      {/* Hardware-Accelerated Fixed Viewport Background Stage */}
      {activeBackground && activeBackground !== 'none' && (
        <div className="gpu-bg-stage">
          {isVideoBackground ? (
            <video
              ref={bgVideoRef}
              src={activeBackground}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              disableRemotePlayback
              onLoadedData={clearEarlyBodyBg}
              className="gpu-bg-media select-none"
            />
          ) : (
            <img
              src={activeBackground}
              alt=""
              decoding="async"
              fetchPriority="high"
              draggable={false}
              onLoad={clearEarlyBodyBg}
              className="gpu-bg-media select-none"
            />
          )}
          {tintOpacity > 0 && (
            <div
              className="gpu-bg-tint"
              style={{
                backgroundColor: tintColor,
                opacity: tintOpacity / 100
              }}
            />
          )}
        </div>
      )}

      {/* Live Save Status Indicator */}
      <div className="fixed top-4 right-4 z-40 pointer-events-none transition-all duration-300">
        {saveStatus === 'saving' && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-900/90 backdrop-blur border border-neutral-700/80 text-neutral-300 text-xs shadow-2xl animate-in fade-in duration-200">
            <div className="w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
            <span className="font-medium">Saving...</span>
          </div>
        )}
        {saveStatus === 'saved' && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-900/90 backdrop-blur border border-emerald-500/50 text-emerald-400 text-xs shadow-2xl animate-in fade-in duration-200">
            <Check size={14} className="text-emerald-400" />
            <span className="font-medium">Saved</span>
          </div>
        )}
        {saveStatus === 'error' && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-950/90 backdrop-blur border border-red-500/60 text-red-300 text-xs shadow-2xl animate-in fade-in duration-200 pointer-events-auto">
            <AlertCircle size={14} className="text-red-400" />
            <span className="font-medium">Save failed</span>
            <button onClick={() => saveGridState()} className="underline ml-1 font-semibold hover:text-white">Retry</button>
          </div>
        )}
      </div>

      {/* Middle-Right Clickable Settings Side Tab */}
      <button
        id="settings-side-tab"
        type="button"
        onClick={() => setIsSettingsOpen(true)}
        title="Open Settings"
        aria-label="Open Settings"
        className={`fixed right-0 top-1/2 -translate-y-1/2 z-40 dynamic-ui-bg border border-r-0 border-neutral-700/70 hover:border-neutral-500/90 rounded-l-xl py-3.5 pl-2 pr-1.5 shadow-2xl flex flex-col items-center justify-center gap-1.5 text-neutral-400 hover:text-white transition-all duration-200 cursor-pointer group ${
          isSettingsOpen ? 'translate-x-full opacity-0 pointer-events-none' : 'translate-x-0 opacity-85 hover:opacity-100 hover:pr-2.5'
        }`}
      >
        <ChevronLeft size={14} className="text-neutral-400 group-hover:text-white group-hover:-translate-x-0.5 transition-transform duration-200" />
        <Settings size={15} className="text-neutral-400 group-hover:text-white group-hover:rotate-45 transition-transform duration-300" />
      </button>

      {/* Main Content */}
      <main className="w-full mx-auto px-4 sm:px-6 lg:px-8 pt-0 pb-28 min-h-screen relative z-10">
        <div className="grid-stack" ref={gridContainerRef}></div>

        {/* Recycle Bin Drop Zone / Button */}
        {showRecycleBin && (
          <div 
            onClick={() => setIsRecycleBinModalOpen(true)}
            className="recycle-bin-zone fixed bottom-6 right-6 w-[88px] h-[88px] dynamic-ui-bg border-2 border-neutral-800/60 rounded-[1.25rem] shadow-2xl z-[200] flex flex-col items-center justify-center cursor-pointer transition-all hover:bg-neutral-800/50 hover:border-neutral-600 hover:scale-105 active:scale-95 group"
          >
            <img src="https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Wastebasket/3D/wastebasket_3d.png" alt="Recycle Bin" className="w-10 h-10 mb-0.5 drop-shadow-md opacity-90 group-hover:opacity-100 group-hover:scale-110 transition-all" />
            <span className="text-[11px] font-medium text-neutral-400 group-hover:text-neutral-300 tracking-wide">Recycle Bin</span>
            {recycleBin.length > 0 && (
              <div className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] font-bold rounded-full h-6 min-w-6 px-1 flex items-center justify-center shadow-lg border-2 border-neutral-900 z-10">
                {recycleBin.length}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Floating Bar */}
      <div 
        className={`fixed bottom-0 left-0 w-full pointer-events-none transition-transform duration-300 ease-out z-40 ${
          isMouseNearBottom || isInputFocused ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="max-w-xl mx-auto mb-6 px-4 pointer-events-auto">
          
          {/* Smart Input Bar */}
          <div className="relative group">
            <div className="absolute inset-0 bg-emerald-500/10 blur-2xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></div>
            <div 
              className={`relative flex items-center bg-neutral-900/90 backdrop-blur-md border transition-all duration-300 shadow-2xl overflow-visible ${
                isInputFocused ? 'border-emerald-500/50 ring-1 ring-emerald-500/30 rounded-b-3xl rounded-t-lg' : 'border-neutral-800 hover:border-neutral-700 rounded-full'
              }`}
            >
              <div className="pl-5 pr-3 text-neutral-400 shrink-0">
                <Search size={20} />
              </div>
              <div className="relative flex-1 flex items-center min-w-0 pr-4">
                {!searchQuery && (
                  <div className="absolute inset-y-0 left-0 flex items-center pointer-events-none select-none">
                    <StartarrLogo size="sm" className="mr-3 shrink-0" />
                    <span className="text-neutral-500 text-sm truncate hidden sm:inline">Type an app name or URL...</span>
                  </div>
                )}
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setIsInputFocused(true)}
                  onBlur={() => {
                     setIsInputFocused(false);
                  }}
                  onKeyDown={handleKeyDown}
                  className="w-full bg-transparent border-none outline-none py-4 text-neutral-200 focus:ring-0 text-base z-10"
                />
              </div>
              {searchQuery && (
                <div className="flex items-center pr-2 gap-1">
                  <button 
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setSearchQuery('');
                    }}
                    className="p-2 text-neutral-500 hover:text-neutral-300 transition-colors rounded-full hover:bg-neutral-800"
                  >
                    <X size={18} />
                  </button>
                  <button 
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const query = searchQuery.trim();
                      const isUrl = /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/.*)?$/i.test(query);

                      if (isUrl || (query.length > 0 && query.includes('.'))) {
                        const formattedUrl = /^https?:\/\//i.test(query) ? query : 'https://' + query;
                        
                        setIsInputFocused(false);
                        setSearchQuery('');

                        const newId = 'shortcut_' + Date.now();
                        const fallbackDomain = (() => { try { return new URL(formattedUrl).hostname; } catch { return formattedUrl; } })();
                        const initialIcon = getFaviconUrl(formattedUrl);
                        
                        const newItem = {
                          id: newId,
                          type: 'app' as const,
                          title: getDomainBrand(formattedUrl) || fallbackDomain,
                          url: formattedUrl,
                          iconUrl: initialIcon,
                          isLoading: true,
                          w: 1, h: 8
                        };

                        // Instantly add it
                        deletedIdsRef.current.delete(String(newItem.id));
                        itemRegistry.current.set(String(newItem.id), newItem);
                        addWidgetToGrid(newItem);
                        setShortcuts(prev => {
                          const updated = [...prev, newItem];
                          shortcutsRef.current = updated;
                          try {
                            localStorage.setItem('shortcuts', JSON.stringify(updated));
                          } catch (e) {}
                          saveSettingsToDb({ shortcuts_json: JSON.stringify(updated) });
                          return updated;
                        });
                        debouncedSaveGridState(100);

                        // Fetch metadata in the background
                        setTimeout(() => updateShortcutDynamically(newId, { isLoading: false }), 20000);
                        const brandQuery = getDomainBrand(formattedUrl) || '';
                        apiFetch('/api/scrape-metadata', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ url: formattedUrl, query: brandQuery })
                        })
                        .then(res => res.json())
                        .then(data => {
                          let chosenIcon = (data.icons && data.icons.length > 0) ? pickBestColouredIcon(data.icons, formattedUrl) : initialIcon;
                          let updatedTitle = (data.title && data.title.trim() && data.title !== 'error') ? data.title.trim() : (getDomainBrand(formattedUrl) || fallbackDomain);
                          
                          updateShortcutDynamically(newId, {
                             title: updatedTitle,
                             iconUrl: chosenIcon,
                             isLoading: false
                          });
                        })
                        .catch(err => {
                          console.error("Failed to add custom shortcut", err);
                          updateShortcutDynamically(newId, { isLoading: false });
                        })
                        .finally(() => {
                          updateShortcutDynamically(newId, { isLoading: false });
                        });
                      } else if (filteredApps.length > 0) {
                        handleAddShortcut(filteredApps[highlightedIndex]);
                      }
                    }}
                    className="p-2 bg-blue-500 text-white hover:bg-blue-600 transition-colors rounded-full shadow-lg"
                  >
                    <ArrowRight size={18} />
                  </button>
                </div>
              )}
            </div>

            {/* Suggestions Dropdown */}
            {isInputFocused && searchQuery.trim().length > 0 && (
              <div className="absolute bottom-full left-0 w-full mb-1 bg-neutral-900 border border-neutral-800 rounded-t-3xl rounded-b-lg shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-200 z-50">
                
                {/* Quick Add Terminal Widget Suggestion */}
                {(searchQuery.toLowerCase().includes('term') ||
                  searchQuery.toLowerCase().includes('ssh') ||
                  searchQuery.toLowerCase().includes('shell') ||
                  searchQuery.toLowerCase().includes('bash') ||
                  searchQuery.toLowerCase().includes('widget')) && (
                  <div
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setIsInputFocused(false);
                      setSearchQuery('');
                      addTerminalWidget();
                    }}
                    className="px-4 py-3 cursor-pointer flex items-center justify-between bg-blue-600/10 hover:bg-blue-600/20 border-b border-neutral-800 transition-colors group"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400 group-hover:scale-105 transition-transform">
                        <TerminalIcon size={16} />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-neutral-100 flex items-center gap-2">
                          <span>Add Terminal Widget</span>
                          <span className="text-[10px] bg-blue-500/20 text-blue-300 px-1.5 py-0.5 rounded font-mono uppercase">SSH</span>
                        </div>
                        <p className="text-xs text-neutral-400">Multi-tab SSH shell with customizable transparency</p>
                      </div>
                    </div>
                    <Plus size={16} className="text-blue-400" />
                  </div>
                )}

                {filteredApps.length > 0 ? (
                  <ul className="py-2">
                    {filteredApps.map((app, idx) => (
                      <li 
                        key={app.url}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleAddShortcut(app);
                        }}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        className={`px-4 py-3 cursor-pointer flex items-center space-x-3 transition-colors ${
                          idx === highlightedIndex ? 'bg-neutral-800/80' : 'hover:bg-neutral-800/40'
                        }`}
                      >
                        <div className="w-8 h-8 rounded-full bg-neutral-800 flex items-center justify-center flex-shrink-0 overflow-hidden">
                           <img 
                             src={app.iconUrl || getFaviconUrl(app.url)} 
                             onLoad={(e) => {
                               const target = e.currentTarget;
                               if (target.naturalWidth > 0 && target.naturalWidth <= 1 && target.naturalHeight <= 1) {
                                 target.onerror = null;
                                 target.src = '/default-globe.svg';
                               }
                             }}
                             onError={(e) => {
                               const target = e.currentTarget;
                               target.onerror = null;
                               target.src = '/default-globe.svg';
                             }}
                             className="w-full h-full object-cover"
                             alt=""
                           />
                        </div>
                        <div className="flex flex-col overflow-hidden">
                          <span className="text-sm font-medium text-neutral-200 truncate">{app.title}</span>
                          <span className="text-xs text-neutral-500 truncate">{app.url.replace(/^https?:\/\//, '')}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : searchResults.length > 0 ? (
                  <ul className="py-2">
                    <li className="px-4 py-1 text-[10px] font-bold text-neutral-500 uppercase tracking-wider bg-neutral-900 sticky top-0">Web Search</li>
                    {searchResults.map((res, idx) => (
                      <li 
                        key={idx}
                        className={`px-4 py-3 flex items-center gap-3 cursor-pointer ${
                          idx === highlightedIndex 
                            ? 'bg-blue-600/20 text-white border-l-2 border-blue-500' 
                            : 'text-neutral-400 hover:bg-neutral-800 hover:text-white border-l-2 border-transparent'
                        }`}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onMouseDown={(e) => { e.preventDefault(); handleAddShortcut({ title: res.title, url: res.url, iconUrl: getFaviconUrl(res.url) }); }}
                      >
                        <div className="w-8 h-8 rounded-full bg-neutral-800 flex items-center justify-center flex-shrink-0 overflow-hidden">
                           <img 
                             src={getFaviconUrl(res.url)}
                             onLoad={(e) => {
                               const target = e.currentTarget;
                               if (target.naturalWidth > 0 && target.naturalWidth <= 1 && target.naturalHeight <= 1) {
                                 target.onerror = null;
                                 target.src = '/default-globe.svg';
                               }
                             }}
                             onError={(e) => {
                               const target = e.currentTarget;
                               target.onerror = null;
                               target.src = '/default-globe.svg';
                             }}
                             className="w-full h-full object-cover"
                             alt=""
                           />
                        </div>
                        <div className="flex flex-col overflow-hidden">
                          <span className="text-sm font-medium text-neutral-200 truncate">{res.title}</span>
                          <span className="text-xs text-neutral-500 truncate">{res.url.replace(/^https?:\/\//, '')}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="px-4 py-6 text-center">
                    {isSearching ? (
                      <div className="flex flex-col items-center justify-center gap-2">
                        <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                        <p className="text-neutral-500 text-xs">Searching web...</p>
                      </div>
                    ) : (
                      <>
                        <p className="text-neutral-400 text-sm mb-1">No matching apps found</p>
                        {searchQuery.includes('.') ? (
                          <p className="text-neutral-500 text-xs">Press Enter to add custom URL</p>
                        ) : (
                          <p className="text-neutral-500 text-xs">Type a valid URL to add</p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Settings Side Panel */}
      <div 
        id="settings-panel"
        className={`fixed inset-y-0 right-0 z-50 w-full max-w-sm bg-neutral-900 border-l border-neutral-800 shadow-2xl transform transition-transform duration-300 ease-in-out flex flex-col ${
          isSettingsOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="p-6 border-b border-neutral-800 flex justify-between items-center bg-neutral-900/50 backdrop-blur sticky top-0 z-10 shrink-0">
          <div className="flex items-center gap-2.5">
            <StartarrLogo size="sm" />
            <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Settings</span>
          </div>
          <button onClick={() => setIsSettingsOpen(false)} className="text-neutral-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-neutral-800">
             <X size={24} />
          </button>
        </div>
        
        <div className="p-6 space-y-8 overflow-y-auto flex-1">
          
          
          {/* Background Settings */}
          <section className="border-t border-neutral-800 pt-6">
            <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wider mb-4">Features</h3>
            <div className="flex items-center justify-between">
              <span className="text-sm text-neutral-300">Show Recycle Bin</span>
              <button
                onClick={() => {
                  const val = !showRecycleBin;
                  setShowRecycleBin(val);
                  try { localStorage.setItem('showRecycleBin', String(val)); } catch (e) {}
                  saveSettingsToDb({ show_recycle_bin: val });
                }}
                className={`w-11 h-6 rounded-full transition-colors relative ${showRecycleBin ? 'bg-emerald-500' : 'bg-neutral-700'}`}
              >
                <div className={`absolute top-1 bottom-1 w-4 bg-white rounded-full transition-transform ${showRecycleBin ? 'translate-x-6' : 'translate-x-1'}`}></div>
              </button>
            </div>
          </section>

          <section className="border-t border-neutral-800 pt-6">
            <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wider mb-4">Background & Theme</h3>
            
            <div className="space-y-4">
              <div>
                <label className="flex items-center justify-center w-full p-4 border-2 border-dashed border-neutral-700 rounded-xl hover:border-neutral-500 hover:bg-neutral-800/50 cursor-pointer transition-all group">
                  <div className="flex flex-col items-center space-y-2">
                    <Upload size={24} className="text-neutral-500 group-hover:text-neutral-400" />
                    <span className="text-sm font-medium text-neutral-400 group-hover:text-neutral-300">
                      {uploadingBg ? 'Uploading...' : 'Upload Image or Video'}
                    </span>
                  </div>
                  <input type="file" accept="image/*,video/*" className="hidden" onChange={handleUploadBg} disabled={uploadingBg} />
                </label>
              </div>

                <div className="grid grid-cols-3 gap-2 mt-4">
                  <div 
                    onClick={() => changeBackground('none')}
                    className={`aspect-video rounded-lg cursor-pointer overflow-hidden relative border-2 flex items-center justify-center bg-neutral-950 ${activeBackground === 'none' ? 'border-emerald-500' : 'border-transparent hover:border-neutral-700'}`}
                  >
                     <span className="text-xs text-neutral-500 font-medium">None</span>
                  </div>
                  {PRESET_BACKGROUNDS.map(preset => (
                    <div 
                      key={preset.id}
                      onClick={() => changeBackground(preset.url)}
                      className={`aspect-video rounded-lg cursor-pointer overflow-hidden relative group border-2 bg-neutral-950 ${activeBackground === preset.url ? 'border-emerald-500' : 'border-transparent hover:border-neutral-700'}`}
                      title={preset.name}
                    >
                      {isSettingsOpen && (
                        <img
                          src={preset.url}
                          alt={preset.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover pointer-events-none"
                        />
                      )}
                      <div className="absolute inset-0 bg-black/25 group-hover:bg-black/10 transition-colors" />
                      <div className="absolute bottom-1 left-1 bg-black/70 rounded px-1.5 py-0.5 backdrop-blur-sm pointer-events-none">
                        <span className="text-[10px] font-medium text-neutral-200 tracking-tight leading-none block">{preset.name}</span>
                      </div>
                    </div>
                  ))}
                  {backgrounds.map(bg => (
                    <div 
                      key={bg.id}
                      onClick={() => changeBackground(bg.url)}
                      className={`aspect-video rounded-lg cursor-pointer overflow-hidden relative group border-2 bg-neutral-950 ${activeBackground === bg.url ? 'border-emerald-500' : 'border-transparent hover:border-neutral-700'}`}
                    >
                      {isSettingsOpen && (
                        bg.type === 'video' ? (
                          <video
                            src={`${bg.url}#t=0.1`}
                            preload="metadata"
                            muted
                            playsInline
                            disablePictureInPicture
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        ) : (
                          <img
                            src={bg.url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        )
                      )}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <button onClick={(e) => handleDeleteBg(bg.id, bg.url, e)} className="p-1.5 bg-red-500/80 hover:bg-red-500 text-white rounded-md transition-colors">
                          <Trash size={14} />
                        </button>
                      </div>
                      <div className="absolute bottom-1 left-1 bg-black/60 rounded px-1 backdrop-blur-sm">
                        {bg.type === 'video' ? <VideoIcon size={10} className="text-neutral-300" /> : <ImageIcon size={10} className="text-neutral-300" />}
                      </div>
                    </div>
                  ))}
                </div>

              <div className="pt-4 space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-sm text-neutral-400">Tint Color</label>
                  <div className="flex items-center space-x-3">
                    <span className="text-xs text-neutral-500 uppercase">{tintColor}</span>
                    <input 
                      type="color" 
                      value={tintColor} 
                      onChange={(e) => setTintColor(e.target.value)}
                      className="w-8 h-8 rounded cursor-pointer bg-transparent border-0 p-0"
                    />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <label className="text-sm text-neutral-400">Tint Opacity</label>
                    <span className="text-sm font-medium text-neutral-300">{tintOpacity}%</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" max="100" 
                    value={tintOpacity} 
                    onChange={(e) => setTintOpacity(Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </div>

              </div>
            </div>
          </section>

          {/* Layout Size */}
          <section>
            <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wider mb-4">Grid Layout Size</h3>
            <div className="grid grid-cols-3 gap-3">
               {(['small', 'medium', 'large'] as LayoutSize[]).map(size => (
                 <button 
                   key={size}
                   onClick={() => setLayoutSize(size)}
                   className={`py-3 rounded-xl border ${layoutSize === size ? 'bg-blue-500/20 border-blue-500 text-blue-400' : 'bg-neutral-800/50 border-neutral-700 text-neutral-300 hover:bg-neutral-800'} capitalize font-medium transition-colors`}
                 >
                   {size}
                 </button>
               ))}
            </div>
            <p className="text-xs text-neutral-500 mt-3">Changes the density and size of application icons.</p>
          </section>

          {/* Categories & Containers */}
          <section>
            <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wider mb-4">Category Containers</h3>
            <div className="space-y-4 mb-8">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <label className="text-sm text-neutral-400">UI Opacity</label>
                  <span className="text-sm font-medium text-neutral-300">{uiOpacity}%</span>
                </div>
                <input 
                  type="range" 
                  min="0" max="100" 
                  value={uiOpacity} 
                  onChange={(e) => setUiOpacity(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </div>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <label className="text-sm text-neutral-400">UI Blur</label>
                  <span className="text-sm font-medium text-neutral-300">{uiBlur}px</span>
                </div>
                <input 
                  type="range" 
                  min="0" max="64" 
                  value={uiBlur} 
                  onChange={(e) => setUiBlur(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </div>
            </div>
            
            <p className="text-sm text-neutral-400 mb-4">Add visual separators to organize your dashboard.</p>
            
            <div className="flex space-x-2 mb-6">
              <input 
                type="text" 
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addContainerToGrid(newCategoryName);
                }}
                placeholder="Custom category name..."
                className="flex-1 bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-neutral-200 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50"
              />
              <button 
                 onClick={() => addContainerToGrid(newCategoryName)}
                 className="bg-neutral-100 hover:bg-white text-neutral-900 px-6 rounded-xl font-semibold transition-colors flex items-center gap-2"
              >
                 <Plus size={18} />
                 Add
              </button>
            </div>

            <div>
               <h4 className="text-xs font-semibold text-neutral-500 mb-3 uppercase tracking-wider">Default Categories</h4>
               <div className="flex flex-wrap gap-2 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
                  {DEFAULT_CATEGORIES.map(cat => (
                    <button 
                      key={cat}
                      onClick={() => addContainerToGrid(cat)}
                      className="flex items-center space-x-2 bg-neutral-800/50 hover:bg-neutral-700 border border-neutral-700 px-3 py-2 rounded-lg text-sm text-neutral-300 transition-colors group"
                    >
                      <span>{cat}</span>
                      <Plus size={14} className="text-neutral-500 group-hover:text-neutral-300 transition-colors" />
                    </button>
                  ))}
               </div>
            </div>
          </section>

          {/* Dashboard Widgets */}
          <section className="pt-4 border-t border-neutral-800">
            <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wider mb-2">Widgets</h3>
            <p className="text-xs text-neutral-500 mb-4">Scalable dynamic widgets that adapt across Small, Medium, and Large layout modes.</p>

            <div className="p-3.5 rounded-2xl bg-neutral-950/70 border border-neutral-800/80 hover:border-neutral-700/80 transition-all flex items-center justify-between gap-3">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-400 shrink-0">
                  <TerminalIcon size={18} />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-neutral-200">Terminal Shell (SSH)</h4>
                  <p className="text-[11px] text-neutral-400 truncate">Multi-tab SSH with customizable transparency & profiles</p>
                </div>
              </div>

              <button
                onClick={() => {
                  addTerminalWidget();
                  setIsSettingsOpen(false);
                }}
                className="bg-blue-600 hover:bg-blue-500 text-white px-3.5 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 flex items-center gap-1.5 shadow-lg shadow-blue-600/30 active:scale-95"
              >
                <Plus size={14} />
                <span>Add</span>
              </button>
            </div>
          </section>

          {/* Data Backup & Recovery */}
          <section className="pt-4 border-t border-neutral-800">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wider">Backup & Data Recovery</h3>
              <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-medium">WAL Mode</span>
            </div>
            <p className="text-xs text-neutral-500 mb-4">Export or restore your entire dashboard layout, shortcuts, widgets, and themes.</p>

            {backupMessage && (
              <div className="mb-3 p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-300 flex items-center justify-between">
                <span>{backupMessage}</span>
                <button onClick={() => setBackupMessage(null)} className="text-neutral-400 hover:text-white ml-2">
                  <X size={12} />
                </button>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                onClick={async () => {
                  try {
                    const res = await apiFetch('/api/backup/export');
                    if (!res.ok) throw new Error('Export failed');
                    const blob = await res.blob();
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `startarr-backup-${new Date().toISOString().slice(0, 10)}.json`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    window.URL.revokeObjectURL(url);
                    setBackupMessage('Backup exported successfully!');
                  } catch (e: any) {
                    setBackupMessage('Export failed: ' + (e?.message || 'Unknown error'));
                  }
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-800/80 hover:bg-neutral-700/80 border border-neutral-700 text-neutral-200 text-xs font-semibold transition-all active:scale-[0.98]"
              >
                <Download size={14} className="text-blue-400" />
                <span>Export Dashboard Backup (.json)</span>
              </button>

              <label className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-800/80 hover:bg-neutral-700/80 border border-neutral-700 text-neutral-200 text-xs font-semibold transition-all cursor-pointer active:scale-[0.98]">
                <FileUp size={14} className="text-emerald-400" />
                <span>{backupRestoring ? 'Restoring...' : 'Restore from Backup File'}</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  disabled={backupRestoring}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setBackupRestoring(true);
                    setBackupMessage('Restoring backup...');
                    try {
                      const text = await file.text();
                      const json = JSON.parse(text);
                      const res = await apiFetch('/api/backup/restore', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(json)
                      });
                      if (!res.ok) {
                        const err = await res.json().catch(() => ({}));
                        throw new Error(err.error || 'Restore failed');
                      }
                      setBackupMessage('Dashboard restored successfully! Refreshing profile...');
                      setTimeout(() => {
                        if (typeof reloadProfile === 'function') {
                          reloadProfile();
                        }
                      }, 600);
                    } catch (err: any) {
                      setBackupMessage('Restore error: ' + (err?.message || 'Invalid backup file'));
                    } finally {
                      setBackupRestoring(false);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>
            <div className="mt-3 flex items-center gap-2 text-[11px] text-neutral-500">
              <HardDrive size={12} className="text-neutral-400" />
              <span>Automated rolling SQLite snapshots active</span>
            </div>
          </section>

        </div>

        {/* Settings Footer with User info & Logout */}
        <div className="p-4 border-t border-neutral-800 bg-neutral-900/95 backdrop-blur shrink-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-neutral-800 border border-neutral-700/80 flex items-center justify-center text-neutral-300 font-semibold text-xs shrink-0 shadow-inner">
              {user?.username ? user.username.charAt(0).toUpperCase() : <User size={14} />}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-neutral-200 truncate">{user?.username || 'User'}</p>
              <p className="text-[10px] text-neutral-500">Signed in</p>
            </div>
          </div>

          <button
            onClick={() => {
              setIsSettingsOpen(false);
              logout();
            }}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 border border-red-500/20 hover:border-red-500/30 text-xs font-semibold transition-all duration-200 active:scale-95 shadow-sm shrink-0"
            title="Sign Out"
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
      
      {/* Context Menu */}
      {contextMenu.visible && contextMenu.shortcut && (
        <div 
          id="app-context-menu"
          className="fixed z-[99999] bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl py-3 w-64 max-h-[calc(100vh-24px)] overflow-y-auto animate-in fade-in zoom-in duration-150 flex flex-col"
          style={{ top: contextMenu.y, left: contextMenu.x, zIndex: 999999 }}
          onMouseLeave={() => setContextMenu(prev => ({ ...prev, visible: false }))}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-4 pb-3 mb-3 border-b border-neutral-800 flex items-center space-x-3">
             <div className="relative w-8 h-8 rounded bg-neutral-800 flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
               {contextMenu.shortcut.type === 'container' ? (
                 <LayoutGrid size={16} className="text-neutral-400" />
               ) : (
                 <>
                   <img 
                        src={contextMenu.shortcut.iconUrl || getFaviconUrl(contextMenu.shortcut.url)} 
                        style={{
                          filter: contextMenu.shortcut.invertIcon ? 'invert(1)' : 'none',
                          backgroundColor: contextMenu.shortcut.iconBackground === 'white' ? 'white' : contextMenu.shortcut.iconBackground === 'black' ? 'black' : 'transparent',
                          padding: contextMenu.shortcut.iconBackground === 'white' || contextMenu.shortcut.iconBackground === 'black' ? '2px' : '0'
                        }} 
                        onLoad={(e) => {
                          const target = e.currentTarget;
                          if (target.naturalWidth > 0 && target.naturalWidth <= 1 && target.naturalHeight <= 1) {
                            target.onerror = null;
                            target.src = '/default-globe.svg';
                          }
                        }}
                        onError={(e) => { 
                          const target = e.currentTarget;
                          target.onerror = null;
                          target.src = '/default-globe.svg';
                        }}
                        className="w-full h-full object-cover" 
                   />
                   {(contextMenu.shortcut.badgeText || '').trim() && (
                     <span
                       className="absolute bottom-0 right-0 z-10 uppercase truncate pointer-events-none select-none"
                       style={{
                         maxWidth: 'calc(100% - 2px)',
                         padding: '0.5px 2.5px',
                         fontSize: '7px',
                         lineHeight: 1.05,
                         letterSpacing: '0.04em',
                         fontFamily: "'Anton', Impact, 'Arial Black', sans-serif",
                         backgroundColor: '#ffffff',
                         color: '#000000',
                         borderRadius: '2px',
                         border: '1px solid rgba(0,0,0,0.85)',
                         boxShadow: '0 1px 3px rgba(0,0,0,0.65)'
                       }}
                     >
                       {(contextMenu.shortcut.badgeText || '').trim()}
                     </span>
                   )}
                 </>
               )}
             </div>
             <span className="text-sm font-semibold text-neutral-200 truncate">{contextMenu.shortcut.title || 'Unknown'}</span>
          </div>
          
          <div className="px-4 flex flex-col space-y-3 mb-3">
            <div className="flex flex-col space-y-1">
              <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Label</label>
              <input 
                type="text" 
                value={contextMenu.shortcut.title || ''}
                onChange={e => {
                  const newVal = e.target.value;
                  setContextMenu(prev => ({ ...prev, shortcut: { ...prev.shortcut!, title: newVal } }));
                  updateShortcutDynamically(contextMenu.shortcut!.id, { title: newVal });
                }}
                className="w-full bg-neutral-950/50 border border-neutral-800 rounded-lg px-2 py-1.5 text-xs text-neutral-200 focus:outline-none focus:border-blue-500/50 transition-colors"
              />
            </div>
            {contextMenu.shortcut.type !== 'container' && (
              <>
                <div className="flex flex-col space-y-1">
                  <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">URL</label>
                  <input 
                    type="text" 
                    value={contextMenu.shortcut.url || ''}
                    onChange={e => {
                      const newVal = e.target.value;
                      setContextMenu(prev => ({ ...prev, shortcut: { ...prev.shortcut!, url: newVal } }));
                      updateShortcutDynamically(contextMenu.shortcut!.id, { url: newVal });
                    }}
                    className="w-full bg-neutral-950/50 border border-neutral-800 rounded-lg px-2 py-1.5 text-xs text-neutral-200 focus:outline-none focus:border-blue-500/50 transition-colors"
                  />
                </div>
                <div className="flex flex-col space-y-1">
                  <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Icon URL</label>
                  <input 
                    type="text" 
                    value={contextMenu.shortcut.iconUrl || ''}
                    onChange={e => {
                      const newVal = e.target.value;
                      setContextMenu(prev => ({ ...prev, shortcut: { ...prev.shortcut!, iconUrl: newVal } }));
                      updateShortcutDynamically(contextMenu.shortcut!.id, { iconUrl: newVal });
                    }}
                    className="w-full bg-neutral-950/50 border border-neutral-800 rounded-lg px-2 py-1.5 text-xs text-neutral-200 focus:outline-none focus:border-blue-500/50 transition-colors"
                  />
                </div>
                
                {(() => {
                  let domain = '';
                  try {
                    domain = new URL(contextMenu.shortcut.url).hostname;
                  } catch(e) {}
                  if (!domain) return null;
                  
                  const actualDomain = getActualDomain(contextMenu.shortcut.url);
                  const actualBrand = getDomainBrand(contextMenu.shortcut.url);

                  const rawTitle = contextMenu.shortcut.title || '';
                  const domainClean = domain.replace(/^www\./, '').split('.')[0] || '';
                  // Clean rawTitle to strip subheadings like " – log in or sign up"
                  const cleanTitle = rawTitle.split(/[-|–|—|:•·]/)[0].trim();
                  const slug1 = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
                  const slug2 = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
                  const slug3 = domainClean.toLowerCase().replace(/[^a-z0-9]/g, '');
                  const slug4 = actualBrand.toLowerCase().replace(/[^a-z0-9]/g, '');
                  const slug5 = actualDomain ? actualDomain.replace(/[^a-z0-9]/g, '') : '';
                  const slug6 = actualBrand.toLowerCase().replace(/(x|to|app|tv|online|re|io|ws|is)$/, '');

                  // STRICT: Slugs must have length >= 3 to prevent single-letter collisions like 'c' matching Coinbase!
                  const slugs = [...new Set([slug1, slug2, slug3, slug4, slug5, slug6].filter(s => s && s.length >= 3))];
                  
                  const currentIcon = (
                    contextMenu.shortcut?.iconUrl &&
                    contextMenu.shortcut.iconUrl !== '/default-globe.svg' &&
                    !contextMenu.shortcut.iconUrl.includes('default-globe.svg')
                  ) ? contextMenu.shortcut.iconUrl : '';

                  let candidateIcons: string[] = [];

                  if (quickIconSearch.trim()) {
                    // User is actively searching: Show verified searched icons
                    const term = quickIconSearch.trim().toLowerCase();
                    const matchingExtra = (contextMenu.extraIcons || []).filter(ico =>
                      ico.toLowerCase().includes(term)
                    );
                    candidateIcons = [...new Set([...searchedIcons, ...matchingExtra])];
                  } else {
                    // Default view: Curated, verified icons without blind 404 URL flooding
                    const defaults: string[] = [];
                    if (currentIcon) {
                      defaults.push(currentIcon);
                    }
                    if (contextMenu.defaultBrandIcons && contextMenu.defaultBrandIcons.length > 0) {
                      defaults.push(...contextMenu.defaultBrandIcons);
                    }
                    if (contextMenu.hasScanned && contextMenu.extraIcons && contextMenu.extraIcons.length > 0) {
                      defaults.push(...contextMenu.extraIcons);
                    }
                    if (actualDomain) {
                      defaults.push(`https://unavatar.io/${actualDomain}?fallback=false`);
                      defaults.push(`https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${actualDomain}&size=128`);
                      defaults.push(`https://icon.horse/icon/${actualDomain}`);
                    }
                    if (domain && domain !== actualDomain) {
                      defaults.push(`https://unavatar.io/${domain}?fallback=false`);
                      defaults.push(`https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${domain}&size=128`);
                      defaults.push(`https://icon.horse/icon/${domain}`);
                    }
                    if (contextMenu.extraIcons && contextMenu.extraIcons.length > 0 && !contextMenu.hasScanned) {
                      defaults.push(...contextMenu.extraIcons);
                    }
                    candidateIcons = defaults;
                  }

                  // Strict filter: NEVER include default globe icon, dead faviconkit, .ico files, or URLs that failed to load
                  const validRaw = [...new Set(candidateIcons)].filter(ico =>
                    ico &&
                    ico !== '/default-globe.svg' &&
                    !ico.includes('default-globe.svg') &&
                    !ico.includes('faviconkit.com') &&
                    !failedIconUrls.has(ico) &&
                    !ico.toLowerCase().endsWith('.ico') &&
                    !ico.toLowerCase().includes('.ico?') &&
                    !ico.toLowerCase().includes('favicon.ico')
                  );

                  // Always show HQ coloured and original logos first sorted by quality score; custom monochrome variants at the end
                  const colouredOptions = validRaw.filter(ico => !isMonochromeOrBlackIcon(ico));
                  const sortedColoured = [...colouredOptions].sort((a, b) => getIconQualityScore(b) - getIconQualityScore(a));
                  const monoOptions = validRaw.filter(ico => isMonochromeOrBlackIcon(ico));
                  const rankedIcons = [...sortedColoured, ...monoOptions];

                  // Ensure currently selected icon stays first in default view, and cap default view to 5 icons max!
                  const isExpandedView = Boolean(quickIconSearch.trim() || contextMenu.hasScanned);
                  let displayedIcons: string[];
                  if (!isExpandedView) {
                    const orderedDefault = currentIcon && rankedIcons.includes(currentIcon)
                      ? [currentIcon, ...rankedIcons.filter(i => i !== currentIcon)]
                      : rankedIcons;
                    displayedIcons = orderedDefault.slice(0, 5);
                  } else {
                    displayedIcons = rankedIcons.slice(0, 24);
                  }

                  return (
                    <div className="flex flex-col space-y-2 mt-3">
                       <div className="flex items-center justify-between">
                         <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider flex items-center gap-1.5">
                           <span>Quick Icons</span>
                           {(contextMenu.isScanning || isSearchingIcons) && (
                             <RefreshCw size={10} className="animate-spin text-blue-400" />
                           )}
                         </label>
                         <span className="text-[9px] text-neutral-500 font-medium">
                           {contextMenu.isScanning
                             ? 'Scanning...'
                             : isSearchingIcons
                               ? 'Searching...'
                               : displayedIcons.length > 0
                                 ? `${displayedIcons.length} HD Logos`
                                 : '0 Logos'}
                         </span>
                       </div>

                       {/* Inline Scan & Search bar placed prominently ABOVE the gallery */}
                       <div className="flex gap-1.5 pt-0.5">
                         <div className="relative flex-1">
                           <input
                             type="text"
                             value={quickIconSearch}
                             onChange={(e) => setQuickIconSearch(e.target.value)}
                             onKeyDown={(e) => {
                               if (e.key === 'Enter') {
                                 e.preventDefault();
                                 if (contextMenu.shortcut?.url) {
                                   scanQuickIcons(contextMenu.shortcut.url, quickIconSearch.trim());
                                 }
                               }
                             }}
                             placeholder="Search site logos... (e.g. nba, plex)"
                             className="w-full bg-neutral-950/80 border border-neutral-800 rounded-lg px-2 py-1 text-[11px] text-neutral-200 placeholder-neutral-600 focus:outline-none focus:border-blue-500/50 transition-colors"
                           />
                           {quickIconSearch && (
                             <button
                               type="button"
                               onClick={() => setQuickIconSearch('')}
                               className="absolute right-1.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300"
                             >
                               <X size={11} />
                             </button>
                           )}
                         </div>
                         <button
                           type="button"
                           disabled={contextMenu.isScanning || isSearchingIcons}
                           onClick={() => {
                             if (contextMenu.shortcut?.url) {
                               scanQuickIcons(contextMenu.shortcut.url, quickIconSearch.trim());
                             }
                           }}
                           className="px-2 py-1 bg-neutral-950/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 hover:border-neutral-700 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-colors shrink-0 disabled:opacity-50"
                           title="Scan website for HD logos"
                         >
                           {contextMenu.isScanning || isSearchingIcons ? (
                             <RefreshCw size={11} className="animate-spin text-blue-400" />
                           ) : (
                             <Search size={11} className="text-blue-400" />
                           )}
                           <span>{contextMenu.isScanning ? 'Scanning' : 'Scan'}</span>
                         </button>
                       </div>
                       
                       {/* Thumbnail Gallery */}
                       {displayedIcons.length > 0 ? (
                         <div className="flex gap-2 flex-wrap max-h-36 overflow-y-auto pr-1">
                            {displayedIcons.map((ico, idx) => (
                               <button 
                                  key={idx}
                                  type="button"
                                  title="Select icon"
                                  onClick={() => {
                                     updateShortcutDynamically(contextMenu.shortcut!.id, { iconUrl: ico });
                                     setContextMenu(prev => ({ ...prev, shortcut: { ...prev.shortcut!, iconUrl: ico } }));
                                  }}
                                  className={`w-8 h-8 min-w-[32px] min-h-[32px] max-w-[32px] max-h-[32px] rounded-lg bg-neutral-800/90 border overflow-hidden flex items-center justify-center transition-all p-1 shrink-0 ${
                                    contextMenu.shortcut?.iconUrl === ico 
                                      ? 'border-blue-500 ring-2 ring-blue-500/50 bg-blue-500/20' 
                                      : 'border-neutral-700/60 hover:border-neutral-500 hover:bg-neutral-700/60'
                                  }`}
                               >
                                  <img 
                                     src={ico} 
                                     alt="icon"
                                     className="w-6 h-6 max-w-[24px] max-h-[24px] object-contain rounded" 
                                     onLoad={(e) => {
                                        const img = e.currentTarget;
                                        const isSvg = ico.toLowerCase().includes('.svg') || ico.includes('cdn.simpleicons.org');
                                        // Strictly eliminate low quality icons (< 48px width or height) to keep out pixelated images
                                        if (!isSvg && img.naturalWidth > 0 && (img.naturalWidth < 48 || img.naturalHeight < 48)) {
                                           setFailedIconUrls(prev => new Set(prev).add(ico));
                                        }
                                     }}
                                     onError={() => { 
                                        if (ico !== contextMenu.shortcut?.iconUrl) {
                                           setFailedIconUrls(prev => new Set(prev).add(ico));
                                        }
                                     }} 
                                  />
                               </button>
                            ))}
                         </div>
                       ) : (
                         <div className="py-2.5 px-2 text-center text-neutral-500 text-[11px] bg-neutral-950/40 rounded-lg border border-neutral-800/60">
                           {isSearchingIcons || contextMenu.isScanning ? (
                             <span className="flex items-center justify-center gap-1.5 text-blue-400">
                               <RefreshCw size={12} className="animate-spin" /> Searching icons...
                             </span>
                           ) : quickIconSearch.trim() ? (
                             <span>No logos found for "{quickIconSearch}". Try another search term or click Scan.</span>
                           ) : (
                             <span>No site icons found. Use the search bar above to find logos.</span>
                           )}
                         </div>
                       )}
                    </div>
                  );
                })()}
                
                <div className="flex flex-col space-y-2 mt-3 border-t border-neutral-800/50 pt-3">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Invert Color</label>
                    <div 
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        const newVal = !contextMenu.shortcut.invertIcon;
                        updateShortcutDynamically(contextMenu.shortcut!.id, { invertIcon: newVal });
                        setContextMenu(prev => ({ ...prev, shortcut: { ...prev.shortcut!, invertIcon: newVal } }));
                      }}
                      className={`cursor-pointer min-w-[40px] w-10 h-5 rounded-full transition-colors relative flex items-center px-0.5 shrink-0 ${contextMenu.shortcut.invertIcon ? 'bg-blue-500' : 'bg-neutral-700'}`}
                    >
                      <div className={`w-4 h-4 rounded-full bg-white transition-transform shadow-sm ${contextMenu.shortcut.invertIcon ? 'translate-x-5' : 'translate-x-0'}`} />
                    </div>
                  </div>
                  
                  <div className="flex flex-col space-y-1">
                    <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider mb-0.5">Icon Background</label>
                    <div className="flex gap-2">
                      {(['transparent', 'white', 'black'] as const).map(bg => (
                        <button
                          key={bg}
                          onClick={() => {
                            updateShortcutDynamically(contextMenu.shortcut!.id, { iconBackground: bg });
                            setContextMenu(prev => ({ ...prev, shortcut: { ...prev.shortcut!, iconBackground: bg } }));
                          }}
                          className={`flex-1 py-1.5 text-[10px] rounded-md capitalize transition-colors border ${contextMenu.shortcut.iconBackground === bg || (!contextMenu.shortcut.iconBackground && bg === 'transparent') ? 'bg-blue-500/20 text-blue-400 border-blue-500/50' : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:bg-neutral-800'}`}
                        >
                          {bg === 'transparent' ? 'None' : bg}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col space-y-1 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Icon Badge</label>
                      <span className="text-[9px] text-neutral-500">Bottom-Right</span>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        maxLength={10}
                        placeholder="e.g. DEV, STAGE, V2"
                        value={contextMenu.shortcut.badgeText || ''}
                        onChange={e => {
                          const newVal = e.target.value;
                          setContextMenu(prev => ({ ...prev, shortcut: { ...prev.shortcut!, badgeText: newVal } }));
                          updateShortcutDynamically(contextMenu.shortcut!.id, { badgeText: newVal });
                        }}
                        className="w-full bg-neutral-950/50 border border-neutral-800 rounded-lg pl-2.5 pr-7 py-1.5 text-xs text-neutral-200 uppercase placeholder:normal-case placeholder-neutral-600 focus:outline-none focus:border-blue-500/50 transition-colors"
                      />
                      {contextMenu.shortcut.badgeText && (
                        <button
                          type="button"
                          onClick={() => {
                            setContextMenu(prev => ({ ...prev, shortcut: { ...prev.shortcut!, badgeText: '' } }));
                            updateShortcutDynamically(contextMenu.shortcut!.id, { badgeText: '' });
                          }}
                          className="absolute right-2 text-neutral-500 hover:text-neutral-300 transition-colors"
                          title="Clear badge"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

              </>
            )}
          </div>
          
          <div className="px-4 pt-2 border-t border-neutral-800">
            <button 
              className="w-full px-3 py-2 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300 rounded-md transition-colors flex items-center justify-center border border-red-500/20"
              onClick={() => {
                const id = contextMenu.shortcut!.id;
                window.removeShortcut(id);
                setContextMenu({ visible: false, x: 0, y: 0, shortcut: null });
              }}
            >
              <Trash2 size={12} className="mr-1.5" /> Delete
            </button>

          </div>
        </div>
      )}


      
      {isAddingShortcut && (
        <div className="fixed inset-0 bg-black/60 z-[200] flex items-center justify-center backdrop-blur-sm animate-in fade-in">
          <div className="bg-neutral-900 border border-neutral-800 text-white px-6 py-5 rounded-2xl shadow-2xl flex items-center gap-4">
            <Loader2 className="animate-spin text-blue-500" size={28} />
            <div className="flex flex-col">
              <span className="font-bold text-lg">Adding Shortcut</span>
              <span className="text-neutral-400 text-sm">Discovering site icons and metadata...</span>
            </div>
          </div>
        </div>
      )}

      {isRecycleBinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsRecycleBinModalOpen(false)}></div>
          <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
            <div className="flex justify-between items-center p-5 border-b border-neutral-800 bg-neutral-900/50 backdrop-blur shrink-0">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Trash2 size={20} className="text-neutral-400" />
                Recycle Bin
              </h2>
              <button onClick={() => setIsRecycleBinModalOpen(false)} className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-800 transition-colors">
                <X size={24} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1 bg-neutral-950/50">
              {recycleBin.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 text-neutral-500 space-y-3">
                  <Trash size={48} className="opacity-20" />
                  <p>Recycle Bin is empty</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {recycleBin.map((item, idx) => (
                    <div key={item.id + idx} className="flex items-center justify-between p-3 bg-neutral-900 border border-neutral-800 rounded-xl hover:border-neutral-700 transition-colors">
                      <div className="flex items-center space-x-3 overflow-hidden">
                         <div className="w-10 h-10 shrink-0 bg-neutral-800 rounded-lg flex items-center justify-center">
                            {item.iconUrl ? <img src={item.iconUrl} className="w-6 h-6 object-contain" /> : <LayoutGrid size={16} className="text-neutral-400" />}
                         </div>
                         <div className="overflow-hidden">
                           <p className="text-sm font-medium text-white truncate">{item.title}</p>
                           <p className="text-xs text-neutral-500 uppercase">{item.type}</p>
                         </div>
                      </div>
                      <div className="flex space-x-2 shrink-0 ml-2">
                        <button 
                          onClick={() => {
                            // Restore item
                            const restoreId = String(item.id);
                            deletedIdsRef.current.delete(restoreId);
                            if (item.children) {
                              item.children.forEach(c => deletedIdsRef.current.delete(String(c.id)));
                            }

                            setRecycleBin(prev => prev.filter(i => String(i.id) !== restoreId));

                            const registerRestored = (entry: ShortcutItem) => {
                              itemRegistry.current.set(String(entry.id), { ...entry, id: String(entry.id) });
                              if (entry.children) entry.children.forEach(registerRestored);
                            };
                            registerRestored(item);

                            setShortcuts(prev => {
                              if (prev.find(i => String(i.id) === restoreId)) return prev;
                              const updated = [...prev, item];
                              shortcutsRef.current = updated;
                              return updated;
                            });

                            if (gridInstance.current && !document.querySelector(`.grid-stack [gs-id="${restoreId}"]`)) {
                              addWidgetToGrid(item);
                              debouncedSaveGridState(100);
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-medium bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 rounded-lg transition-colors"
                        >
                          Restore
                        </button>
                        <button 
                          onClick={() => {
                            // Perm Delete
                            setRecycleBin(prev => {
                               const updated = prev.filter(i => i.id !== item.id);
                               // Auto-saved by useEffect
                               return updated;
                            });
                          }}
                          className="p-1.5 text-neutral-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {recycleBin.length > 0 && (
              <div className="p-4 border-t border-neutral-800 bg-neutral-900/50 backdrop-blur flex justify-end">
                <button 
                  onClick={() => {
                    setRecycleBin([]);
                    // Auto-saved by useEffect
                  }}
                  className="px-4 py-2 text-sm font-medium text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors"
                >
                  Empty Recycle Bin
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Terminal Widget Portals mounted directly into GridStack nodes */}
      {Array.from(terminalMounts.entries()).map(([id, { el, item }]) => {
        const currentItem = itemRegistry.current.get(id) || shortcuts.find(s => s.id === id) || item;
        return createPortal(
          <React.Suspense fallback={<div className="w-full h-full bg-neutral-900/60 rounded-xl flex items-center justify-center text-xs text-neutral-500">Loading Terminal...</div>}>
            <TerminalWidget
              key={id}
              item={currentItem}
              layoutSize={layoutSize}
              onUpdateConfig={(cfg) => updateWidgetConfig(id, cfg)}
              onRemove={() => {
                if ((window as any).removeShortcut) {
                  (window as any).removeShortcut(id);
                }
              }}
            />
          </React.Suspense>,
          el
        );
      })}

    </div>
  );
}
