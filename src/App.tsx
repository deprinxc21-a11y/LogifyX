import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import ApprovedHomepage from './ApprovedHomepage';
import LegalPages from './LegalPages';
import MarketplacePage from './MarketplacePage';

import { getCurrentUser, signIn, signUp, signOut } from './appwrite';
const AccountDashboard = lazy(() => import('./AccountDashboard'));
const ServicePanel = lazy(() => import('./ServicePanel'));
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  CreditCard,
  Filter,
  Headphones,
  Menu,
  Minus,
  Monitor,
  Package,
  Plus,
  Search,
  Bell,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  X,
  Eye,
  EyeOff,
  Zap,
  UserRound,
  LogOut,
  Smartphone,
  Instagram,
  History,
  LifeBuoy,
  CircleUserRound,
  MessageCircle,
  Globe,
  Home,
  Radio,
  Shield,
  Clock3,
} from 'lucide-react';

type HomepageBanner = { id:string; title:string; description:string; imageUrl:string; alt:string; buttonText:string; destinationUrl:string; active:boolean; order:number };

// Customer checkout uses the single LogifyX-approved OPay account, not provider-supplied bank details.
const OPAY_BANK = { bankName: 'OPay', accountName: 'TIMOTHY CHISOM OGUGBUAJA', accountNumber: '6111768308' };

type LogsCategory = { id:number; name:string; description?:string; image?:string|null; price:string; currency?:string; available_quantity:number; parent_category?:{id:number;name:string} };
type LogsParentCategory = { id:number; name:string; description?:string; image?:string|null; available_categories_count?:number };
type Product = {
  id: number;
  name: string;
  category: string;
  price: number;
  oldPrice?: number;
  rating: number;
  badge?: string;
  description: string;
  icon: typeof Box;
  tone: string;
  tag: string;
  imageUrl?: string;
  published?: boolean;
  availableStock?: number;
  duration?: string;
  warranty?: string;
  supplierId?: 'xclusiveplugs' | 'surepluglogs' | 'manual';
  isSurePlugProduct?: boolean;
  supplierProductId?: string;
  pricingPending?: boolean;
};

const defaultProducts: Product[] = [
  {
    id: 1,
    name: 'Telegram Premium Gift — 3 Months',
    category: 'Telegram Premium',
    price: 18000,
    oldPrice: 22000,
    rating: 4.9,
    badge: 'Featured',
    description: 'A three-month Telegram Premium gift plan. Confirm recipient details and availability before fulfilment.',
    icon: Sparkles,
    tone: 'blue',
    tag: 'PREMIUM GIFT',
  },
  {
    id: 2,
    name: 'Telegram Premium Gift — 6 Months',
    category: 'Telegram Premium',
    price: 32000,
    oldPrice: 39000,
    rating: 4.9,
    badge: 'Popular',
    description: 'A six-month Telegram Premium gift plan for a recipient username you provide.',
    icon: Sparkles,
    tone: 'purple',
    tag: 'PREMIUM GIFT',
  },
  {
    id: 3,
    name: 'Telegram Premium Gift — 12 Months',
    category: 'Telegram Premium',
    price: 55000,
    oldPrice: 65000,
    rating: 4.9,
    badge: 'Best value',
    description: 'A twelve-month Telegram Premium gift plan. Availability is confirmed before fulfilment.',
    icon: BadgeCheck,
    tone: 'gold',
    tag: 'ANNUAL PLAN',
  },
  {
    id: 4,
    name: 'Canva Pro — 30-Day Subscription',
    category: 'Creative tools',
    price: 7500,
    rating: 4.8,
    badge: 'Creative pick',
    description: 'A sample 30-day Canva Pro subscription listing for design and content workflows.',
    icon: Sparkles,
    tone: 'rose',
    tag: 'CREATIVE TOOLS',
  },
  {
    id: 5,
    name: 'CapCut Pro — 30-Day Subscription',
    category: 'Creative tools',
    price: 8000,
    rating: 4.8,
    description: 'A sample 30-day CapCut Pro subscription listing for video editing workflows.',
    icon: Monitor,
    tone: 'slate',
    tag: 'VIDEO TOOLS',
  },
  {
    id: 6,
    name: 'Spotify Premium — 30-Day Plan',
    category: 'Streaming',
    price: 6500,
    rating: 4.7,
    description: 'A sample 30-day Spotify Premium subscription listing. Confirm current availability before fulfilment.',
    icon: Headphones,
    tone: 'green',
    tag: 'STREAMING',
  },
  {
    id: 7,
    name: 'YouTube Premium — 30-Day Plan',
    category: 'Streaming',
    price: 8500,
    rating: 4.7,
    description: 'A sample 30-day YouTube Premium subscription listing. Confirm current availability before fulfilment.',
    icon: Monitor,
    tone: 'rose',
    tag: 'STREAMING',
  },
  {
    id: 8,
    name: 'Microsoft 365 Personal — 30 Days',
    category: 'Productivity',
    price: 12000,
    rating: 4.8,
    badge: 'Work essentials',
    description: 'A sample 30-day Microsoft 365 Personal subscription listing for productivity tools.',
    icon: Code2,
    tone: 'cream',
    tag: 'PRODUCTIVITY',
  },
  {
    id: 9,
    name: 'Foreign X Account — 7–10 Years Old, 30+ Followers',
    category: 'X/Twitter accounts',
    price: 0,
    rating: 0,
    description: 'Reference label supplied: foreign X account, 7–10 years old, with 30+ followers. Availability and permitted transfer method must be confirmed.',
    icon: UserRound,
    tone: 'slate',
    tag: 'DRAFT LISTING',
    published: false,
  },
  {
    id: 10,
    name: 'Fresh Facebook Account — All Countries',
    category: 'Facebook accounts',
    price: 0,
    rating: 0,
    description: 'Reference label supplied: fresh Facebook accounts for all countries. Details, availability and permitted transfer method must be confirmed.',
    icon: UserRound,
    tone: 'blue',
    tag: 'DRAFT LISTING',
    published: false,
  },
  {
    id: 11,
    name: 'X/Twitter Account — Below 50 Followers',
    category: 'X/Twitter accounts',
    price: 0,
    rating: 0,
    description: 'Reference label supplied: X/Twitter accounts below 50 followers. Account age, country and availability were not specified.',
    icon: UserRound,
    tone: 'slate',
    tag: 'DRAFT LISTING',
    published: false,
  },
  {
    id: 12,
    name: 'X/Twitter Account — With Followers',
    category: 'X/Twitter accounts',
    price: 0,
    rating: 0,
    description: 'Reference label was incomplete: X/Twitter account with followers. Follower range and other details must be confirmed.',
    icon: UserRound,
    tone: 'slate',
    tag: 'DRAFT LISTING',
    published: false,
  },
  {
    id: 13,
    name: 'Tutorials — Details to Be Added',
    category: 'Tutorials',
    price: 0,
    rating: 0,
    description: 'Reference category supplied: tutorials. Topics, format, contents and delivery method have not yet been provided.',
    icon: BookOpen,
    tone: 'gold',
    tag: 'DRAFT LISTING',
    published: false,
  },
];

const categories = [
  { name: 'All products', icon: ShoppingBag, count: '08' },
  { name: 'Telegram Premium', icon: Sparkles, count: '03' },
  { name: 'Creative tools', icon: Monitor, count: '02' },
  { name: 'Streaming', icon: Headphones, count: '02' },
  { name: 'Productivity', icon: Code2, count: '01' },
];

const money = (amount: number) => '₦' + amount.toLocaleString('en-NG');

const quickLinks = [
  { title: 'Buy Numbers', description: 'Get virtual numbers instantly', icon: Smartphone, detail: 'Choose a country and service to request a virtual number for SMS verification.' },
  { title: 'Boost Socials', description: 'Grow followers and engagement', icon: Instagram, detail: 'Explore social media promotion options for Instagram, TikTok, YouTube and more.' },
  { title: 'Social Logs', description: 'Explore approved digital services', icon: Shield, detail: 'Browse LogifyX-reviewed digital services and subscriptions.' },
  { title: 'Support', description: 'Get help from our team', icon: LifeBuoy, detail: 'Contact LogifyX support and follow up on a question or order.' },
  { title: 'Telegram Stars', description: 'Manage Telegram star credits', icon: Star, detail: 'Explore Telegram Stars options and availability.' },
  { title: 'eSIM', description: 'Activate eSIM instantly', icon: Globe, detail: 'Choose a supported destination and explore available eSIM plans.' },
  { title: 'Temporary SMS', description: 'Receive temporary SMS codes', icon: Radio, detail: 'Choose a supported country and service to request a temporary SMS number.' },
  { title: 'Rentals', description: 'Rent virtual services on demand', icon: Clock3, detail: 'Explore longer-term virtual number rental options.' },
  { title: 'Proxies', description: 'Secure proxies for browsing', icon: Shield, detail: 'Explore proxy locations and connection options.' },
  { title: 'Website Design', description: 'Custom Websites • Landing Pages', icon: Globe, detail: 'Explore LogifyX website design services for business websites and landing pages. Contact our team to discuss your project, requirements and quotation.' },
  { title: 'Online Store Setup', description: 'E-commerce • WhatsApp Store', icon: ShoppingBag, detail: 'Explore LogifyX online store setup for e-commerce and WhatsApp storefronts. Contact our team to discuss your products, store requirements and quotation.' },
  { title: 'Business Verification', description: 'Verified Badge • CAC Check', icon: BadgeCheck, detail: 'Explore LogifyX business verification assistance, verified badge guidance and CAC checks. Contact our team to discuss eligibility and requirements.' },
];

function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [catalogueAppearance, setCatalogueAppearance] = useState<Record<string, any>>({"background":"white","cardSize":"compact","desktopColumns":4,"mobileColumns":2,"cardStyle":"rounded","imageSize":"medium","layout":"grid","showDescription":true,"showRatings":true,"showBadges":true,"buttonColor":"green"});
  const [logsLoading] = useState(false);
  const [logsError] = useState('');
  const [category, setCategory] = useState('All products');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('featured');
  const [cart, setCart] = useState<Record<number, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [checkoutEmail, setCheckoutEmail] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<{ reference: string; amount: number; bank: { bankName: string; accountName: string; accountNumber: string } } | null>(null);
  const [transferReference, setTransferReference] = useState('');
  const [accountUser, setAccountUser] = useState<{ userId: string; email?: string; name?: string; role?: string } | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [adminAllowed, setAdminAllowed] = useState(false);
  const isAdminPath = (path: string) => path === '/admin' || path.startsWith('/admin/');
  const [adminRoute, setAdminRoute] = useState(() => isAdminPath(window.location.pathname));
  const [adminAccessLoading, setAdminAccessLoading] = useState(true);
  const [accountOpen, setAccountOpen] = useState(false);
  type CustomerRoute = 'home' | 'catalogue' | 'cart' | 'orders' | 'account';
  const routeFromPath = (path: string): CustomerRoute => path === '/catalogue' ? 'catalogue' : path === '/cart' ? 'cart' : path === '/orders' ? 'orders' : path === '/account' ? 'account' : 'home';
  const [customerRoute, setCustomerRoute] = useState<CustomerRoute>(() => routeFromPath(window.location.pathname));
  const [accountInitialTab, setAccountInitialTab] = useState<'dashboard'|'orders'>('dashboard');
  const [walletTab, setWalletTab] = useState(false);
  const [supportTab, setSupportTab] = useState(false);
  const [initialSupportMessage, setInitialSupportMessage] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false);
  const [showRecoveryConfirm, setShowRecoveryConfirm] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const authSubmitLock = useRef(false);
  const [recoveryMode, setRecoveryMode] = useState<'request' | 'complete' | null>(null);
  const [recoveryTokenId, setRecoveryTokenId] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoverySecret, setRecoverySecret] = useState('');
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryConfirm, setRecoveryConfirm] = useState('');
  const [activeQuickLink, setActiveQuickLink] = useState<(typeof quickLinks)[number] | null>(null);
  const [socialLogsPage, setSocialLogsPage] = useState(() => window.location.pathname === '/social-logs');
  const [legalPath, setLegalPath] = useState(() => window.location.pathname);

  const navigateCustomer = (route: CustomerRoute, replace = false) => {
    const path = route === 'home' ? '/' : `/${route}`;
    if (window.location.pathname !== path) {
      if (replace) window.history.replaceState({ logifyxCustomerRoute: route }, '', path);
      else window.history.pushState({ logifyxCustomerRoute: route }, '', path);
    }
    setCustomerRoute(route); setCartOpen(route === 'cart');
    setAccountOpen((route === 'orders' || route === 'account') && Boolean(accountUser));
    setAccountInitialTab(route === 'orders' ? 'orders' : 'dashboard');
    setWalletTab(false); setSupportTab(false); setMobileOpen(false); setActiveQuickLink(null);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if ((route === 'orders' || route === 'account') && !accountUser) { setAuthMode('signin'); setAuthError('Please sign in to continue'); setAuthOpen(true); }
    else if (route === 'orders' || route === 'account') setAuthOpen(false);
  };

  useEffect(() => {
    const routeTitles: Record<string, string> = {
      '/social-logs': 'Social Logs',
      '/website-design': 'Website Design',
      '/online-store': 'Online Store Setup',
      '/business-verification': 'Business Verification',
    };
    const syncRoute = () => {
      const path = window.location.pathname;
      setLegalPath(path);
      setSocialLogsPage(path === '/social-logs'); setAdminRoute(isAdminPath(path));
      if (['/','/catalogue','/cart','/orders','/account'].includes(path)) {
        const route = routeFromPath(path);
        setCustomerRoute(route); setCartOpen(route === 'cart');
        setAccountOpen((route === 'orders' || route === 'account') && Boolean(accountUser));
        setAccountInitialTab(route === 'orders' ? 'orders' : 'dashboard');
        if (authResolved && (route === 'orders' || route === 'account') && !accountUser) { setAuthMode('signin'); setAuthError('Please sign in to continue'); setAuthOpen(true); }
        else if (authResolved && accountUser && (route === 'orders' || route === 'account')) setAuthOpen(false);
        setWalletTab(false); setSupportTab(false);
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
      const title = routeTitles[window.location.pathname];
      if (title) setActiveQuickLink(quickLinks.find(item => item.title === title) ?? null);
      else setActiveQuickLink(null);
    };
    window.addEventListener('popstate', syncRoute);
    syncRoute();
    return () => window.removeEventListener('popstate', syncRoute);
  }, [accountUser?.userId, authResolved]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [moreMarketplace, setMoreMarketplace] = useState(false);
  const [marketplaceWalletBalance, setMarketplaceWalletBalance] = useState<string>('');
  const [homepageBanners, setHomepageBanners] = useState<HomepageBanner[]>([]);
  const [activeBanner, setActiveBanner] = useState(0);

  useEffect(() => {
    let active = true;
    if (!accountUser) { setMarketplaceWalletBalance(''); return; }
    api.get('/api/wallet').then(({ data }) => {
      if (!active) return;
      const kobo = Number(data?.balanceKobo);
      if (Number.isFinite(kobo) && kobo >= 0) setMarketplaceWalletBalance('₦' + (kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    }).catch(() => { if (active) setMarketplaceWalletBalance(''); });
    return () => { active = false; };
  }, [accountUser?.userId]);

  useEffect(() => {
    api.get('/api/banners').then(({ data }) => setHomepageBanners(Array.isArray(data.banners) ? data.banners : [])).catch(() => setHomepageBanners([]));
    api.get('/api/catalogue-appearance').then(({ data }) => { if (data?.settings) { setCatalogueAppearance(current => ({ ...current, ...data.settings })); if (['featured','az','za','rating'].includes(data.settings.sort)) setSort(data.settings.sort); } }).catch(() => {});
    getCurrentUser().then(user => { setAccountUser(user); setAuthResolved(true); }).catch(() => { setAccountUser(null); setAuthResolved(true); });
    api.get('/api/products').then(({ data }) => {
      if (Array.isArray(data.products)) {
        setProducts(data.products.map((item: Record<string, unknown>) => {
          const base = defaultProducts.find(product => product.id === Number(item.id)) ?? defaultProducts[0];
          return { ...base, ...item, id: Number(item.id), price: Number(item.price), oldPrice: Number(item.oldPrice) || undefined, icon: base.icon } as Product;
        }));
        setProductsError('');
      } else setProductsError('The catalogue response was incomplete.');
    }).catch(() => { setProducts([]); setProductsError('The catalogue could not be loaded. Please refresh to try again.'); }).finally(() => setProductsLoading(false));
  }, []);

  useEffect(() => {
    let active = true;
    if (adminRoute) setAdminAccessLoading(true);
    if (!adminRoute && !accountUser) {
      setAdminAllowed(false);
      return () => { active = false; };
    }
    // Ask the server to validate the existing Appwrite session immediately.
    // Do not wait for the separate client-side user-profile lookup on /admin.
    api.get('/api/admin/access')
      .then(({ data }) => { if (active) setAdminAllowed(data?.allowed === true); })
      .catch(() => { if (active) setAdminAllowed(false); })
      .finally(() => { if (active && adminRoute) setAdminAccessLoading(false); });
    return () => { active = false; };
  }, [accountUser?.userId, adminRoute]);

  useEffect(() => {
    if (homepageBanners.length < 2) { setActiveBanner(0); return; }
    const timer = window.setInterval(() => setActiveBanner(current => (current + 1) % homepageBanners.length), 6000);
    return () => window.clearInterval(timer);
  }, [homepageBanners.length]);

  const moveBanner = (direction: -1 | 1) => {
    setActiveBanner(current => (current + direction + homepageBanners.length) % homepageBanners.length);
  };

  const openAccount = async () => { navigateCustomer('account'); };

  const purchaseSocialLog = async (product: { id:number; name:string; price:number; category:string }) => {
    if (!accountUser) {
      setAuthMode('signin');
      setAuthOpen(true);
      throw new Error('Please sign in to purchase this supplier service.');
    }
    const idempotencyKey = 'lx' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    const { data } = await api.post('/api/xclusiveplugs/logs-purchase', {
      category_id: product.id,
      quantity: 1,
      idempotency_key: idempotencyKey,
    });
    if (data?.status === 'pending_reconciliation' || data?.order?.status === 'pending_reconciliation') {
      return data.message || 'Your order is being reconciled safely. Do not submit it again; check your order history shortly.';
    }
    if (data?.order?.status === 'completed') {
      setNotice('Social Logs purchase successful. Your wallet has been charged.');
      return 'Purchase successful. Your wallet payment is confirmed. Check your Social Logs order history for delivery status.';
    }
    throw new Error(data?.error || 'The purchase could not be confirmed. Please check your order history before trying again.');
  };

  const handleSignOut = async () => {    try {
      await signOut();
      setAccountUser(null);
      setAccountOpen(false);
      setWalletTab(false);
      setSupportTab(false);
      setNotice('You are signed out.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not sign out. Please try again.');
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get('reference');
    if (!reference) return;
    api.post('/api/checkout/verify', { reference })
      .then(({ data }) => {
        setNotice(data.verified ? 'Payment confirmed. Your order is recorded.' : 'Payment is not confirmed yet. Please contact support if you were charged.');
        if (data.verified) setCart({});
      })
      .catch(() => setNotice('We could not confirm this payment yet. Please try again shortly.'))
      .finally(() => window.history.replaceState({}, '', window.location.pathname + window.location.hash));
  }, []);
  const submitAuth = async (event: React.FormEvent) => {
    event.preventDefault();
    if (authSubmitLock.current) return;
    authSubmitLock.current = true;
    setAuthBusy(true);
    setAuthError('');
    const mode = authMode;
    const timeout = new Promise<never>((_, reject) => {
      window.setTimeout(() => reject(Object.assign(new Error('Authentication timed out. Check your connection and try again.'), { code: 'AUTH_TIMEOUT' })), 20000);
    });
    try {
      const authRequest = mode === 'signup'
        ? signUp(authName, authEmail, authPassword)
        : signIn(authEmail, authPassword);
      const user = await Promise.race([authRequest, timeout]);
      if (mode === 'signup') {
        // Send the welcome email only after Appwrite has successfully created
        // the account and issued the authenticated session/JWT. Email failure
        // must never undo or block a successful registration.
        void api.post('/api/auth/welcome', {}).then(({ data }) => {
          console.info('[LogifyX welcome email] Provider accepted registration email', {
            status: data?.status,
            providerMessageIdPresent: Boolean(data?.providerMessageId),
          });
        }).catch((emailError) => {
          console.warn('[LogifyX welcome email] Registration succeeded but email could not be sent', {
            status: (emailError as { status?: number })?.status,
            code: (emailError as { code?: string })?.code,
          });
        });
      }
      setAccountUser(user);
      setAuthOpen(false);
      setAuthPassword('');
      setAuthError('');
      setAccountOpen(true);
      setNotice(mode === 'signup' ? 'Your LogifyX account has been created.' : 'You are signed in.');
    } catch (error) {
      const err = error as { message?: string; code?: number | string; type?: string; response?: unknown };
      console.error('[LogifyX auth] Sign-in request failed', { mode, code: err?.code, type: err?.type, message: err?.message, response: err?.response });
      const code = String(err?.type || err?.code || '').toLowerCase();
      const raw = String(err?.message || '').toLowerCase();
      let message = 'We could not sign you in. Please try again.';
      if (code.includes('invalid_credentials') || code.includes('user_invalid_credentials') || code === '401' || raw.includes('invalid credentials') || raw.includes('invalid password')) {
        message = 'Incorrect email or password. Check your details and try again.';
      } else if (code === 'auth_timeout' || raw.includes('timed out') || raw.includes('timeout')) {
        message = 'Network is taking too long. Check your connection and try again.';
      } else if (raw.includes('network') || raw.includes('failed to fetch') || raw.includes('load failed')) {
        message = 'Network error. Check your connection and try again.';
      } else if (Number(err?.code) >= 500 || raw.includes('service unavailable')) {
        message = 'Login service is temporarily unavailable. Please try again shortly.';
      } else if (err?.message && !/appwrite|request failed|general_/i.test(err.message)) {
        message = err.message;
      }
      setAuthError(message);
      setNotice(message);
    } finally {
      authSubmitLock.current = false;
      setAuthBusy(false);
    }
  };

  const submitPasswordRecovery = async (event: React.FormEvent) => {
    event.preventDefault();
    setAuthBusy(true);
    try {
      const { data } = await api.post<{ tokenId: string }>('/api/auth/recovery/request', { email: authEmail });
      const tokenId = data.tokenId;
      setRecoveryTokenId(tokenId);
      setRecoveryMode('complete');
      setNotice('A 6-digit password reset code has been sent if this email is registered. Check your inbox and spam folder.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not request a password reset. Please try again.');
    } finally { setAuthBusy(false); }
  };

  const finishPasswordRecovery = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(recoveryCode.trim())) {
      setNotice('Enter the 6-digit code sent to your email.');
      return;
    }
    if (recoveryPassword.length < 8 || recoveryPassword !== recoveryConfirm) {
      setNotice('Use at least 8 characters and make sure both passwords match.');
      return;
    }
    setAuthBusy(true);
    try {
      await api.post('/api/auth/recovery/complete', { tokenId: recoveryTokenId, secret: recoveryCode, password: recoveryPassword });
      setRecoveryMode(null);
      setRecoveryCode('');
      setRecoveryTokenId('');
      setRecoveryPassword('');
      setRecoveryConfirm('');
      setAuthMode('signin');
      setNotice('Password updated successfully. Sign in with your new password.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'That code may have expired. Request a new one.');
    } finally { setAuthBusy(false); }
  };

  const beginCheckout = async () => {
    const email = checkoutEmail.trim();
    const at = email.indexOf('@');
    if (at < 1 || email.indexOf('.', at) < at + 2 || email.includes(' ')) {
      setNotice('Enter a valid email address to continue.');
      return;
    }
    setCheckoutBusy(true);
    try {
      const { data } = await api.post('/api/checkout/initialize', {
        email,
        items: cartItems.map(product => ({ id: product.id, quantity: cart[product.id] })),
      });
      if (!data.reference || !Number.isSafeInteger(data.amount)) throw new Error('Order details were not returned. Please try again.');
      setPendingOrder({ reference: data.reference, amount: data.amount, bank: OPAY_BANK });
      setTransferReference('');
      setNotice('Order created. Transfer the exact amount to the OPay account shown below.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Checkout could not start. Please try again.');
      setCheckoutBusy(false);
    }
  };

  const submitTransferReference = async () => {
    if (!pendingOrder || transferReference.trim().length < 4) {
      setNotice('Enter the OPay transfer reference from your receipt.');
      return;
    }
    setCheckoutBusy(true);
    try {
      const { data } = await api.post('/api/checkout/verify', {
        reference: pendingOrder.reference,
        transferReference: transferReference.trim(),
      });
      setNotice(data.message || 'Transfer reference submitted. Your order is awaiting payment verification.');
      setCart({});
      setPendingOrder(null);
      setCartOpen(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'We could not submit the transfer reference.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const publishedProducts = useMemo(() => {
     const disabledIds = (catalogueAppearance.disabledProductIds || []).map(String);
     const disabledCategories = (catalogueAppearance.disabledCategories || []).map((value: string) => String(value).trim().toLowerCase());
     return products.filter(product => product &&
       product.published !== false &&
       !disabledIds.includes(String(product.id)) &&
       !(product.category && disabledCategories.includes(String(product.category).trim().toLowerCase())) &&
       (catalogueAppearance.showOutOfStock !== false || Number(product.availableStock || 0) > 0)
     );
   }, [products, catalogueAppearance.disabledProductIds, catalogueAppearance.disabledCategories, catalogueAppearance.showOutOfStock]);
  const categories = useMemo(() => { const names = Array.from(new Set(publishedProducts.map(p => p.category).filter(Boolean))); const preferred = Array.isArray(catalogueAppearance.categoryOrder) ? catalogueAppearance.categoryOrder.map(String) : String(catalogueAppearance.categoryOrder || '').split(',').map((name:string) => name.trim()).filter(Boolean); names.sort((a,b) => { const ai=preferred.findIndex((name:string)=>name.toLowerCase()===String(a).toLowerCase()); const bi=preferred.findIndex((name:string)=>name.toLowerCase()===String(b).toLowerCase()); return (ai<0?Number.MAX_SAFE_INTEGER:ai)-(bi<0?Number.MAX_SAFE_INTEGER:bi) || String(a).localeCompare(String(b)); }); return [{ name: 'All products', icon: ShoppingBag, count: String(publishedProducts.length).padStart(2, '0') }, ...names.map(name => ({ name, icon: Box, count: String(publishedProducts.filter(p => p.category === name).length).padStart(2, '0') }))]; }, [publishedProducts, catalogueAppearance.categoryOrder]);

  const filtered = useMemo(() => {
    const term = String(query || '').trim().toLocaleLowerCase();
    let list = publishedProducts.filter(p =>
      (category === 'All products' || p.category === category) &&
      (!term || String(p.name || '').toLocaleLowerCase().includes(term) ||
        String(p.description || '').toLocaleLowerCase().includes(term))
    );
    if (sort === 'featured') list = [...list].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    if (sort === 'az') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'za') list = [...list].sort((a, b) => b.name.localeCompare(a.name));
    if (sort === 'rating') list = [...list].sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
    return list;
  }, [publishedProducts, category, query, sort]);

  const cartCount = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  const cartItems = publishedProducts.filter(p => cart[p.id]);
  const subtotal = cartItems.reduce((sum, p) => sum + p.price * cart[p.id], 0);

  const addToCart = (id: number) => {
    const product=products.find(item=>item.id===id);
    const stock=Math.max(0,Number(product?.availableStock)||0);
    if(!product){setNotice('This product is unavailable.');return;}
    if(product.pricingPending===true || !Number.isFinite(Number(product.price)) || Number(product.price)<=0){setNotice('Pricing is being confirmed. This product cannot be purchased yet.');return;}
    if(stock<1){setNotice('This product is out of stock.');return;}
    if((cart[id]||0)>=stock){setNotice('Only '+stock+' unit(s) are currently available.');return;}
    setCart(current => ({ ...current, [id]: (current[id] || 0) + 1 }));
    setNotice('Added to your bag');
    window.setTimeout(() => setNotice(''), 1800);
  };

  const changeQty = (id: number, amount: number) => {
    const stock=Math.max(0,Number(products.find(item=>item.id===id)?.availableStock)||0);
    setCart(current => {
      const next = { ...current, [id]: Math.min(stock,(current[id] || 0) + amount) };
      if (next[id] <= 0) delete next[id];
      return next;
    });
  };

  const normalizedLegalPath = legalPath.length > 1 ? legalPath.replace(/\/+$/, '') : legalPath;
  if (['/terms','/privacy','/refund-policy','/refund','/about','/help-centre','/contact','/faqs'].includes(normalizedLegalPath)) return <LegalPages />;

  if (adminRoute) {
    return (
      <div style={{ minHeight: '100vh', background: '#071326', color: '#172b49', padding: 'clamp(16px, 3vw, 36px)' }}>
        <div style={{ maxWidth: 1440, margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 20, color: '#fff' }}>
            <strong style={{ letterSpacing: 1 }}>LOGIFYX · ADMINISTRATION</strong>
            <a href='/' style={{ color: '#f2c66d', fontWeight: 700, textDecoration: 'none' }}>← Return to storefront</a>
          </div>
          {adminAccessLoading ? (
            <section role='status' style={{ background: '#fff', borderRadius: 14, padding: 28 }}>Verifying administrator access…</section>
          ) : adminAllowed && accountUser ? (
            <Suspense fallback={<section role='status' style={{ background: '#fff', borderRadius: 14, padding: 20 }}>Loading full administrator dashboard…</section>}>
              <AccountDashboard
                user={accountUser}
                initialTab="dashboard"
                onClose={() => { window.history.pushState({}, '', '/'); setAdminRoute(false); window.scrollTo({ top: 0, behavior: 'instant' }); }}
                onOpenService={(title) => { const service = quickLinks.find(item => item.title === title); if (service) { setAdminRoute(false); setActiveQuickLink(service); } }}
              />
            </Suspense>
          ) : adminAllowed ? (
            <section role='status' style={{ background: '#fff', borderRadius: 14, padding: 20 }}>Loading administrator profile…</section>
          ) : (
            <section style={{ maxWidth: 520, margin: '8vh auto', background: '#fff', borderRadius: 16, padding: 28, boxShadow: '0 18px 60px #0003' }}>
              <h1 style={{ marginTop: 0, color: '#102746' }}>Administrator access</h1>
              <p style={{ color: '#526176', lineHeight: 1.6 }}>Sign in with your LogifyX administrator account. The server verifies administrator access; a customer account alone cannot open this centre.</p>
              {!accountUser ? (
                <form onSubmit={submitAuth} style={{ display: 'grid', gap: 12 }}>
                  <label style={{ display: 'grid', gap: 6 }}>Email address<input type='email' autoComplete='username' value={authEmail} onChange={event => setAuthEmail(event.target.value)} required /></label>
                  <label style={{ display: 'grid', gap: 6 }}>Password<input type='password' autoComplete='current-password' value={authPassword} onChange={event => setAuthPassword(event.target.value)} required /></label>
                  {authError && <p role='alert' style={{ color: '#b42318' }}>{authError}</p>}
                  <button type='submit' disabled={authBusy} className='button button-gold'>{authBusy ? 'Signing in…' : 'Sign in securely'}</button>
                </form>
              ) : (
                <p role='alert' style={{ color: '#b42318' }}>This signed-in account is not authorised to access the management centre.</p>
              )}
              <button type='button' onClick={() => { setAdminAccessLoading(true); api.get('/api/admin/access').then(({ data }) => setAdminAllowed(data?.allowed === true)).catch(() => setAdminAllowed(false)).finally(() => setAdminAccessLoading(false)); }} style={{ marginTop: 12, padding: '10px 14px', border: '1px solid #d6deea', borderRadius: 9, background: '#fff', cursor: 'pointer' }}>Check access again</button>
            </section>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`site-shell customer-page-${customerRoute}`}>

      {customerRoute !== 'catalogue' && catalogueAppearance.showAnnouncement!==false && <div className="announcement"><span><ShieldCheck size={14}/> {catalogueAppearance.announcementText || 'Secure • Fast • Reliable'}</span><span className="announcement-right">{accountUser ? <><button onClick={() => void handleSignOut()}><LogOut size={14}/> Sign Out</button>{adminAllowed && <><i>|</i><button type="button" onClick={() => { window.history.pushState({}, '', '/admin'); setAdminRoute(true); window.scrollTo({ top: 0, behavior: 'instant' }); }}><ShieldCheck size={14}/> Storefront Admin</button></>}</> : <button onClick={() => {setAuthMode('signup');setAuthError('');setAuthOpen(true);}}>Register</button>}</span></div>}
      {customerRoute !== 'catalogue' && catalogueAppearance.showHeader!==false && <header className="header lx-approved-header lx-catalogue-header">
        <a className="brand" href="#home" aria-label="Go to LogifyX homepage" onClick={(event) => { event.preventDefault(); navigateCustomer("home"); }}><img src="/logifyx-official.png" alt="LogifyX — Your Trusted Digital Marketplace" style={{ display: "block", width: "min(230px, 42vw)", height: 64, objectFit: "contain" }} /></a>
        <nav className={mobileOpen ? 'nav nav-open lx-readable-menu' : 'nav lx-readable-menu'} style={mobileOpen ? { background:'#0A1628', border:'1px solid #D4AF37', borderRadius:14, padding:14, boxShadow:'0 16px 36px rgba(0,0,0,.32)' } : undefined}>
          <a className="nav-home" href="/" style={{color:'#FFFFFF',fontWeight:700}} onClick={(event) => { event.preventDefault(); navigateCustomer("home"); }}>Home</a>
          <a href="#categories" style={{color:'#FFFFFF',fontWeight:700}} onClick={() => setMobileOpen(false)}>Services⌄</a>
          <a href="#shop" style={{color:'#FFFFFF',fontWeight:700}} onClick={() => setMobileOpen(false)}>Shop⌄</a>
          <a href="#customer-care" style={{color:'#FFFFFF',fontWeight:700}} onClick={() => setMobileOpen(false)}>Support</a>
          <a href="#about" style={{color:'#FFFFFF',fontWeight:700}} onClick={() => setMobileOpen(false)}>About</a>
          <a href="#footer" style={{color:'#FFFFFF',fontWeight:700}} onClick={() => setMobileOpen(false)}>Contact</a>
          <button type="button" style={{color:'#101B2D',background:'#F2C66D',fontWeight:800,border:'1px solid #D4AF37',borderRadius:10,padding:'11px 14px'}} onClick={() => { setMobileOpen(false); if(accountUser){setWalletTab(true);setAccountInitialTab('dashboard');setAccountOpen(true);}else{setAuthMode('signin');setAuthError('Please sign in to fund your wallet.');setAuthOpen(true);} }}><CreditCard size={17}/> Fund Wallet</button>
        </nav>
        <div className="header-actions lx-approved-header-actions">
          <button type="button" aria-label="Search services" onClick={() => { document.getElementById("shop")?.scrollIntoView({behavior:"smooth"}); setTimeout(() => document.getElementById("product-search")?.focus(),350); }}><Search size={20}/></button>
          <button type="button" aria-label="Notifications" onClick={() => setNotice("You are all caught up.")}><Bell size={20}/></button>
          <button type="button" className="lx-dashboard-shortcut" aria-label={accountUser ? "Dashboard — signed in" : "Dashboard — signed out"} title={accountUser ? "Dashboard · Signed in" : "Dashboard · Sign in"} style={{position:'relative',display:'inline-flex',alignItems:'center',justifyContent:'center',width:42,height:42,borderRadius:11,border:'1px solid #D4AF37',background:'#F2C66D',color:'#0A1628',cursor:'pointer'}} onClick={() => { if(accountUser){setWalletTab(false);setAccountInitialTab('dashboard');setAccountOpen(true);navigateCustomer('account');}else{setAuthMode("signin");setAuthError("Please sign in to access your dashboard.");setAuthOpen(true);} }}><CircleUserRound size={22}/><span aria-hidden="true" style={{position:'absolute',right:5,bottom:5,width:8,height:8,borderRadius:'50%',background:accountUser?'#16A34A':'#64748B',border:'1px solid #FFFFFF'}}/></button>
          <button className="mobile-menu" aria-label="Toggle menu" onClick={() => setMobileOpen(!mobileOpen)}>{mobileOpen ? <X/> : <Menu/>}</button>
        </div>     </header>}
      <main>
        {customerRoute === 'catalogue' ? <MarketplacePage
          products={publishedProducts}
          loading={productsLoading}
          error={productsError}
          onBuy={(product) => setSelectedProduct(product as Product)}
          onHome={() => navigateCustomer('home')}
          onNumbers={() => { const item=quickLinks.find(link=>link.title==='Buy Numbers'); if(item)setActiveQuickLink(item); }}
          onHistory={() => navigateCustomer('orders')}
          onWallet={() => { setMoreMarketplace(false); if(accountUser){setWalletTab(true);setSupportTab(false);setAccountOpen(true);}else{setAuthMode('signin');setAuthError('Please sign in to view your wallet.');setAuthOpen(true);} }}
          onSupport={() => { setMoreMarketplace(false); setWalletTab(false); setSupportTab(true); if(accountUser)setAccountOpen(true);else{setAuthMode('signin');setAuthError('Please sign in to contact support.');setAuthOpen(true);} }}
          onAccount={() => { setMoreMarketplace(false); navigateCustomer('account'); }}
          onSettings={() => { setMoreMarketplace(false); navigateCustomer('account'); }}
          onLogout={() => void handleSignOut()}
        /> : <>
        {customerRoute === 'home' && !activeQuickLink && <ApprovedHomepage
          banners={homepageBanners}
          activeBanner={activeBanner}
          onBannerChange={setActiveBanner}
          onService={(title) => { const service = quickLinks.find(item => item.title === title); if (service) setActiveQuickLink(service); }}
          onFundWallet={() => { if (accountUser) { setWalletTab(true); setAccountOpen(true); } else { setAuthMode('signup'); setAuthError(''); setAuthOpen(true); } }}
          socialLinks={Array.isArray(catalogueAppearance.socialLinks) ? catalogueAppearance.socialLinks : []}
          quickLinks={quickLinks}
          onQuickLink={(title) => { const item = quickLinks.find(link => link.title === title); if (!item) return; if (title === 'Social Logs') { window.history.pushState({}, '', '/social-logs'); setSocialLogsPage(true); setActiveQuickLink(item); window.scrollTo({ top: 0, behavior: 'instant' }); return; } if (['Number History','Order History','Account History'].includes(title)) { if (accountUser) setAccountOpen(true); else { setAuthMode('signin'); setAuthOpen(true); } return; } setActiveQuickLink(item); }}
        />}
        <section className="storefront-overview" id="home" style={{display:"flex",flexDirection:"column"}}>
          <div id="about" className="lx-home-section" style={{order:(catalogueAppearance.homepageSectionOrder||["hero","featured","quickLinks","extraServices"]).indexOf("hero")}}>
          {catalogueAppearance.showHero!==false && <div className="approved-hero lx-reference-hero">
            <div className="approved-hero-copy lx-reference-hero-copy">
              <h1 className="lx-reference-title">Your Trusted<br/>Digital <em>Marketplace</em></h1>
              <p>{catalogueAppearance.heroSubtitle || 'Get premium digital products and services at the best prices in Nigeria.'}</p>
              <div className="lx-reference-hero-actions">
                <button type="button" className="button button-gold" onClick={() => document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{catalogueAppearance.heroButtonText || 'Explore Marketplace'} <ArrowRight size={16}/></button>
                <button type="button" className="lx-hero-secondary" onClick={() => document.getElementById('about')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Why LogifyX</button>
              </div>
            </div>
            <div className="approved-hero-art lx-reference-hero-art">
              <img src="/CCE911AF-8439-482B-8D47-78D6D3B10063.jpeg" alt="LogifyX customer using digital services on her phone" />
            </div>
          </div>}
          {catalogueAppearance.showHero!==false && <div className="hero-dots"><b/><i/><i/></div>}
          </div>
          <div className="lx-home-section" style={{order:(catalogueAppearance.homepageSectionOrder||["hero","featured","quickLinks","extraServices"]).indexOf("featured")}}>
          {catalogueAppearance.showFeaturedOffers!==false && homepageBanners.length > 0 && <section id="featured-offers" className="lx-featured-offers lx-slider-v2" aria-label="LogifyX featured offers">
            <div className="lx-featured-heading"><span aria-hidden="true"/><h2>LOGIFYX FEATURED OFFERS</h2><span aria-hidden="true"/></div>
            <div className="lx-slider-v2-viewport">
              <div className="lx-slider-v2-track" style={{ transform: `translate3d(-${activeBanner * 100}%,0,0)` }}>
                {homepageBanners.map((banner, index) => <a className="lx-slider-v2-slide" key={banner.id} href={banner.destinationUrl || "#customer-care"} aria-label={`Open ${banner.title || "LogifyX featured offer"}`} aria-hidden={index !== activeBanner} tabIndex={index === activeBanner ? 0 : -1}>
                  <img src={banner.imageUrl.startsWith("/") ? new URL(banner.imageUrl, window.location.origin).href : banner.imageUrl} alt={banner.alt || banner.title || "LogifyX featured offer"} loading={index === activeBanner ? "eager" : "lazy"} decoding="async" />
                </a>)}
              </div>
              {homepageBanners.length > 1 && <>
                <button type="button" className="lx-slider-v2-arrow lx-slider-v2-prev" aria-label="Previous banner" onClick={() => moveBanner(-1)}>‹</button>
                <button type="button" className="lx-slider-v2-arrow lx-slider-v2-next" aria-label="Next banner" onClick={() => moveBanner(1)}>›</button>
                <div className="lx-slider-v2-dots" aria-label="Choose featured banner">
                  {homepageBanners.map((banner, index) => <button type="button" key={banner.id} aria-label={`Show banner ${index + 1}`} aria-current={index === activeBanner ? "true" : undefined} className={index === activeBanner ? "is-active" : ""} onClick={() => setActiveBanner(index)} />)}
                </div>
              </>}
            </div>
          </section>}
          </div>
          <div className="lx-home-section" style={{order:(catalogueAppearance.homepageSectionOrder||["hero","featured","quickLinks","extraServices"]).indexOf("quickLinks")}}>
          {catalogueAppearance.showQuickLinks!==false && catalogueAppearance.quickLinksEnabled!==false && <section className="lx-quick-links" aria-labelledby="lx-quick-links-title">
            <div className="lx-quick-heading"><h2 id="lx-quick-links-title">Quick Links</h2><p>Access all tools and services quickly</p></div>
            <div className="lx-quick-grid" style={{
              display:'grid',
              gridTemplateColumns:catalogueAppearance.quickLinksLayout==='grid-5'?'repeat(5,minmax(0,1fr))':'repeat(4,minmax(0,1fr))',
              overflowX:undefined,
              gap:Number(catalogueAppearance.quickLinksGap??12),
            }}>{quickLinks.filter(item => !(Array.isArray(catalogueAppearance.hiddenBuiltInQuickLinks) && catalogueAppearance.hiddenBuiltInQuickLinks.includes(item.title))).map(item => { const Icon = item.icon; return <button className="lx-quick-card" key={item.title} style={{
              flex:undefined,
              minHeight:catalogueAppearance.quickLinksSize==='large'?100:catalogueAppearance.quickLinksSize==='small'?64:80,
              borderRadius:catalogueAppearance.quickLinksShape==='circle'?999:catalogueAppearance.quickLinksShape==='pill'?999:catalogueAppearance.quickLinksShape==='square'?4:Number(catalogueAppearance.quickLinksRadius??14),
              background:catalogueAppearance.quickLinksBackground||undefined,color:catalogueAppearance.quickLinksText||undefined,
              borderColor:catalogueAppearance.quickLinksBorder||undefined,
              fontSize:Number(catalogueAppearance.quickLinksTextSize??13),
            }} onClick={() => {
              if (item.title === 'Social Logs') { window.history.pushState({}, '', '/social-logs'); setSocialLogsPage(true); setActiveQuickLink(item); window.scrollTo({ top: 0, behavior: 'instant' }); return; }
              if (['Number History','Order History','Account History'].includes(item.title)) {
                if (accountUser) setAccountOpen(true); else { setAuthMode('signin'); setAuthOpen(true); }
                return;
              }
              setActiveQuickLink(item);
            }}><span className="lx-quick-icon"><Icon size={Number(catalogueAppearance.quickLinksIconSize??19)}/></span><span className="lx-quick-copy"><b>{item.title}</b><small>{item.description}</small></span><ChevronRight className="lx-quick-arrow" size={17}/></button>; })}{(Array.isArray(catalogueAppearance.quickLinks)?catalogueAppearance.quickLinks:[]).filter((link:any)=>link&&link.enabled!==false&&link.name&&link.url).map((link:any)=><a className="lx-quick-card" key={link.id||link.name} style={{
                flex:catalogueAppearance.quickLinksLayout==='horizontal'?'0 0 220px':undefined,
                minHeight:catalogueAppearance.quickLinksSize==='large'?100:catalogueAppearance.quickLinksSize==='small'?64:80,
                borderRadius:catalogueAppearance.quickLinksShape==='circle'?999:catalogueAppearance.quickLinksShape==='pill'?999:catalogueAppearance.quickLinksShape==='square'?4:Number(catalogueAppearance.quickLinksRadius??14),
                background:catalogueAppearance.quickLinksBackground||undefined,color:catalogueAppearance.quickLinksText||undefined,
                borderColor:catalogueAppearance.quickLinksBorder||undefined,
                fontSize:Number(catalogueAppearance.quickLinksTextSize??13),
              }} href={/^(https:\/\/|\/|#)/i.test(String(link.url))?link.url:"#shop"}><span className="lx-quick-icon">{link.imageUrl&&/^https:\/\//i.test(String(link.imageUrl))?<img src={link.imageUrl} alt="" loading="lazy" style={{width:Number(catalogueAppearance.quickLinksIconSize??28),height:Number(catalogueAppearance.quickLinksIconSize??28),objectFit:"contain",borderRadius:6}}/>:(link.icon||"✦")}</span><span className="lx-quick-copy"><b>{link.name}</b><small>Explore {link.name}</small></span><ChevronRight className="lx-quick-arrow" size={17}/></a>)}</div>
          </section>}
          </div>
          {products.some(product => product.isSurePlugProduct === true && product.published !== false) && <div className="lx-home-section lx-sureplug-storefront" aria-labelledby="lx-sureplug-products-title">
            <section className="shop-section lx-catalogue-dark" style={{paddingTop:24,paddingBottom:28}}>
              <div className="section-heading">
                <div>
                  <div className="eyebrow dark-eyebrow"><span /> MORE DIGITAL ACCOUNTS</div>
                  <h2 id="lx-sureplug-products-title">Digital Accounts &amp; Products</h2>
                  <p>Explore more digital products, all in one place.</p>
                </div>
                <div className="catalog-note">SUREPLUGLOGS <b>{products.filter(product => product.isSurePlugProduct === true && product.published !== false).length} PRODUCTS</b></div>
              </div>
              <div className="product-grid">
                {products.filter(product => product.isSurePlugProduct === true && product.published !== false).map(product => {
                  const Icon = product.icon || Package;
                  const stock = Math.max(0, Number(product.availableStock) || 0);
                  return <article className="product-card lx-catalogue-card" key={product.id} role="button" tabIndex={0} onClick={() => setSelectedProduct(product)} onKeyDown={event => { if(event.key === 'Enter' || event.key === ' '){event.preventDefault();setSelectedProduct(product);}}}>
                    <div className="lx-product-image-box">
                      {product.imageUrl ? <img src={product.imageUrl} alt={product.name} loading="lazy" /> : <div className="lx-product-placeholder"><Icon size={42} strokeWidth={1.2}/></div>}
                    </div>
                    <div className="product-info lx-catalogue-info">
                      <div className="product-category">{product.category.toUpperCase()}</div>
                      <h3>{product.name}</h3>
                      {product.description && <p className="lx-product-description">{product.description}</p>}
                      <div className="lx-product-pricing"><strong>{product.pricingPending ? 'Pricing being confirmed' : money(product.price)}</strong></div>
                      <div className={'lx-stock-label '+(stock===0?'is-out':stock<=3?'is-low':'is-available')}>{stock===0?'Out of Stock':stock+' available'}</div>
                      <button type="button" className="lx-product-buy" disabled={stock<1 || product.pricingPending===true} onClick={event => {event.stopPropagation();if(stock>0 && !product.pricingPending)setSelectedProduct(product);}}>{product.pricingPending?'Purchasing unavailable':stock<1?'Out of Stock':'Buy Now'}</button>
                    </div>
                  </article>;
                })}
              </div>
            </section>
          </div>}
          <div className="lx-home-section" style={{order:(catalogueAppearance.homepageSectionOrder||["hero","featured","quickLinks","extraServices"]).indexOf("extraServices")}}>
          
          {catalogueAppearance.showExtraServices!==false && <><div className="approved-section-heading" id="categories"><h2>Explore Our Extra Services</h2><a href="#shop">View All Categories <ArrowRight size={15}/></a></div>
          <div className="approved-category-grid">
            <a href="/website-design" onClick={(event) => { event.preventDefault(); window.history.pushState({}, '', '/website-design'); setActiveQuickLink(quickLinks.find(item => item.title === 'Website Design')!); window.scrollTo({ top: 0, behavior: 'instant' }); }}><span className="category-art art-creative"><Globe/></span><b>Website Design</b><small>Custom Websites • Landing Pages</small></a>
            <a href="/online-store" onClick={(event) => { event.preventDefault(); window.history.pushState({}, '', '/online-store'); setActiveQuickLink(quickLinks.find(item => item.title === 'Online Store Setup')!); window.scrollTo({ top: 0, behavior: 'instant' }); }}><span className="category-art art-productivity"><ShoppingBag/></span><b>Online Store Setup</b><small>E-commerce • WhatsApp Store</small></a>
            <a href="/business-verification" onClick={(event) => { event.preventDefault(); window.history.pushState({}, '', '/business-verification'); setActiveQuickLink(quickLinks.find(item => item.title === 'Business Verification')!); window.scrollTo({ top: 0, behavior: 'instant' }); }}><span className="category-art art-streaming"><BadgeCheck/></span><b>Business Verification</b><small>Verified Badge • CAC Check</small></a>
          </div></>}
          </div>       </section>


        <section className={`shop-section lx-catalogue-dark lx-catalogue-bg-${catalogueAppearance.background} lx-catalogue-size-${catalogueAppearance.cardSize} lx-catalogue-card-${catalogueAppearance.cardStyle} lx-catalogue-image-${catalogueAppearance.imageSize} lx-catalogue-layout-${catalogueAppearance.layout} lx-catalogue-button-${catalogueAppearance.buttonColor} ${catalogueAppearance.showDescription ? '' : 'lx-hide-description'} ${catalogueAppearance.showRatings ? '' : 'lx-hide-rating'} ${catalogueAppearance.showBadges ? '' : 'lx-hide-badges'} ${catalogueAppearance.showSearch===false?'lx-hide-search':''} ${catalogueAppearance.showCategories===false?'lx-hide-categories':''}`} id="shop" style={{
          '--lx-catalogue-columns': catalogueAppearance.desktopColumns ?? 4,
          '--lx-catalogue-tablet-columns': catalogueAppearance.tabletColumns ?? 3,
          '--lx-catalogue-mobile-columns': catalogueAppearance.mobileColumns ?? 2,
          '--lx-store-page-bg': catalogueAppearance.pageBackground || '#071326',
          '--lx-store-card-bg': catalogueAppearance.cardBackground || '#ffffff',
          '--lx-store-card-border': catalogueAppearance.cardBorder || '#e5eaf1',
          '--lx-store-product-name': catalogueAppearance.productName || '#172b49',
          '--lx-store-description': catalogueAppearance.descriptionColor || '#667085',
          '--lx-store-price': catalogueAppearance.priceColor || '#16834a',
          '--lx-store-header-bg': catalogueAppearance.headerBackground || '#07111f',
          '--lx-store-header-text': catalogueAppearance.headerText || '#f8fafc',
          '--lx-store-search-bg': catalogueAppearance.searchBackground || '#101d2e',
          '--lx-store-category-active': catalogueAppearance.categoryActive || '#d9a52f',
          '--lx-store-category-inactive': catalogueAppearance.categoryInactive || '#142338',
          '--lx-store-out-bg': catalogueAppearance.outOfStockBackground || '#e7eaf0',
          '--lx-store-badge-bg': catalogueAppearance.badgeBackground || '#f6ca58',
          '--lx-store-footer-bg': catalogueAppearance.footerBackground || '#071a35',
          '--lx-store-buy-bg': catalogueAppearance.buyBackground || '#16834a',
          '--lx-store-buy-text': catalogueAppearance.buyText || '#ffffff',
          '--lx-store-old-price': catalogueAppearance.oldPriceColor || '#8293a8',
          '--lx-store-buy-radius': (catalogueAppearance.buyButtonRadius ?? 9) + 'px',
          '--lx-store-bottom-bg': catalogueAppearance.bottomNavBackground || '#07111f',
          '--lx-store-bottom-text': catalogueAppearance.bottomNavText || '#9fb0c5',
          '--lx-store-bottom-active': catalogueAppearance.bottomNavActive || '#63e28f',
          '--lx-store-card-radius': (catalogueAppearance.cardRadius ?? 16) + 'px',
          '--lx-store-card-gap': (catalogueAppearance.cardGap ?? 14) + 'px',
          '--lx-store-card-padding': (catalogueAppearance.cardPadding ?? 14) + 'px',
          '--lx-store-image-height': (catalogueAppearance.imageHeight ?? 150) + 'px',
          '--lx-store-title-size': (catalogueAppearance.productTitleSize ?? 15) + 'px',
          '--lx-store-card-min-height': catalogueAppearance.cardHeight === 'short' ? '280px' : catalogueAppearance.cardHeight === 'tall' ? '390px' : '330px',
          '--lx-store-image-ratio': catalogueAppearance.imageRatio === '16:9' ? '16 / 9' : catalogueAppearance.imageRatio === '4:3' ? '4 / 3' : catalogueAppearance.imageRatio === 'wide' ? '2 / 1' : '1 / 1'
        } as React.CSSProperties}>
          {!catalogueAppearance.storeEnabled ? (
            <div className="empty-state"><Package size={28}/><h3>Store temporarily unavailable</h3><p>{catalogueAppearance.maintenanceMessage || "Our store is being updated. Please check back shortly."}</p></div>
          ) : !catalogueAppearance.catalogueEnabled ? (
            <div className="empty-state"><Package size={28}/><h3>Catalogue temporarily unavailable</h3><p>{catalogueAppearance.maintenanceMessage || "The catalogue is temporarily unavailable."}</p></div>
          ) : <>
          <div className="section-heading">
            <div>
              <div className="eyebrow dark-eyebrow">
                <span /> ONE ORGANISED CATALOGUE
              </div>
              <h2>
                Browse the Catalogue
              </h2>
              <p>
                Choose a category, then explore its available products in one place.
              </p>
            </div>
            <div className="catalog-note">
              THE CATALOGUE <b>{String(publishedProducts.length).padStart(2, '0')} LISTINGS</b>
            </div>
          </div>
          <div className="shop-layout">
            <aside className="sidebar" style={{display:catalogueAppearance.showCategories===false?"none":undefined}}>
              <div className="side-title">
                SHOP BY CATEGORIES <span>+</span>
              </div>
              <div className={`lx-category-options lx-category-layout-${['chips','grid','list','horizontal-scroll'].includes(catalogueAppearance.categoryLayout) ? catalogueAppearance.categoryLayout : 'list'}`}>
                {categories.map(item => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.name}
                      className={category === item.name ? 'category active' : 'category'}
                      onClick={() => setCategory(item.name)}
                    >
                      <Icon size={17} />
                      <span>{item.name}</span>
                      <small>{item.count}</small>
                    </button>
                  );
                })}
              </div>
              <div className="sidebar-promo">
                <div className="promo-star">✳</div>
                <b>
                  A little more
                  <br />
                  in every idea.
                </b>
                <p>
                  Explore resources designed to move your next project forward.
                </p>
                <a href="#shop">                  Browse all <ArrowRight size={14} />
                </a>
              </div>
            </aside>
            <div className="catalog">
              <div className="catalog-toolbar">
                <label className="search-box" style={{display:catalogueAppearance.showSearch===false?"none":undefined}}>
                  <Search size={18} />
                  <input
                    id="product-search"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search products..."
                  />
                  <kbd>⌕</kbd>
                </label>
                <label className="lx-mobile-filter" aria-label="Filter products" style={{display:catalogueAppearance.showCategories===false?"none":undefined}}><Filter size={16}/><select value={category} onChange={e=>setCategory(e.target.value)}><option value="All products">Filter products</option>{categories.filter(item=>item.name!=='All products').map(item=><option key={item.name} value={item.name}>{item.name}</option>)}</select><ChevronDown size={14}/></label>
                <label className="sort-box">
                  <Filter size={15} />
                  <span>Sort:</span>
                  <select                    value={sort}
                    onChange={e => setSort(e.target.value)}                    aria-label="Sort products"
                  >
                    <option value="featured">Featured</option>
                    <option value="az">Name: A to Z</option>
                    <option value="za">Name: Z to A</option>
                    <option value="rating">Top rated</option>
                  </select>
                  <ChevronDown size={14} />
                </label>
              </div>
              <div className="results-line lx-catalogue-results">
                <span>Showing <b>{filtered.length}</b> of <b>{publishedProducts.length}</b> products</span>
                <span>Sort: {sort === 'featured' ? 'Featured' : sort === 'az' ? 'Name A–Z' : sort === 'za' ? 'Name Z–A' : 'Top rated'}</span>
              </div>
              {productsLoading ? (
                <div className="empty-state"><Package size={28}/><h3>Loading catalogue…</h3><p>Fetching the latest published products.</p></div>
              ) : productsError ? (
                <div className="empty-state"><Package size={28}/><h3>Catalogue unavailable</h3><p>{productsError}</p></div>
              ) : filtered.length ? (
                <div className="product-grid">
                  {filtered.map((product, index) => {
                    const Icon = product.icon;
                    const stock = Math.max(0, Number(product.availableStock) || 0);
                    const discount = product.oldPrice && product.oldPrice > product.price ? Math.round((product.oldPrice - product.price) / product.oldPrice * 100) : 0;
                    return (
                      <article className="product-card lx-catalogue-card" key={product.id} role="button" tabIndex={0} onClick={() => setSelectedProduct(product)} onKeyDown={event => { if(event.key === 'Enter' || event.key === ' '){event.preventDefault();setSelectedProduct(product);}}}>
                        <div className="lx-product-image-box">
                          {catalogueAppearance.showBadges!==false && product.badge && <span className="product-badge lx-product-admin-badge">{product.badge}</span>}
                          {catalogueAppearance.showProductImage!==false && (product.imageUrl ? <img src={product.imageUrl} alt={product.name} loading="lazy" /> : <div className="lx-product-placeholder"><Icon size={42} strokeWidth={1.2}/></div>)}
                        </div>
                        <div className="product-info lx-catalogue-info">
                          {catalogueAppearance.showCategory!==false && <div className="product-category">{product.category.toUpperCase()}</div>}
                          {catalogueAppearance.showProductName!==false && <h3>{product.name}</h3>}
                          {catalogueAppearance.showDuration!==false && product.duration && <div className="lx-product-duration">{product.duration}</div>}
                          {catalogueAppearance.showWarranty!==false && product.warranty && <div className="lx-product-warranty">{product.warranty}</div>}
                          {catalogueAppearance.showDescription!==false && <p className="lx-product-description">{product.description}</p>}
                          {catalogueAppearance.showRatings!==false && Number(product.rating) > 0 && <div className="lx-product-rating" aria-label={'Rated '+product.rating+' out of 5'}><Star size={13} fill="currentColor"/> {product.rating.toFixed(1)}</div>}
                          <div className="lx-product-pricing" style={{display:catalogueAppearance.showPrice===false?"none":undefined}}>
                            <strong>{money(product.price)}</strong>
                            {catalogueAppearance.showOldPrice!==false && product.oldPrice && product.oldPrice > product.price && <><del>{money(product.oldPrice)}</del><span className="lx-discount">{discount}% OFF</span></>}
                          </div>
                          {catalogueAppearance.showQuantity!==false && catalogueAppearance.stockDisplay!=='hidden' && <div className={'lx-stock-label '+(stock===0?'is-out':stock<=Number(catalogueAppearance.lowStockLevel||3)?'is-low':'is-available')}>
                            {stock===0?(catalogueAppearance.outOfStockText||'Out of Stock'):catalogueAppearance.stockDisplay==='in-stock'?'In Stock':catalogueAppearance.stockDisplay==='low-stock'?(stock<=Number(catalogueAppearance.lowStockLevel||3)?'Only '+stock+' left':'In Stock'):stock+' available'}
                          </div>}
                          {catalogueAppearance.showBuyButton!==false && <button type="button" className="lx-product-buy" disabled={stock<1} onClick={event => {event.stopPropagation();if(stock>0)setSelectedProduct(product);}}>
                            {stock<1?(catalogueAppearance.notifyMeText||catalogueAppearance.outOfStockText||'Out of Stock'):(catalogueAppearance.buyButtonText||'Buy Now')}
                          </button>}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-state">
                  <Search size={28} />
                  <h3>No matching products</h3>
                  <p>{catalogueAppearance.emptyCatalogueMessage || 'Try another search or choose a different category.'}</p>
                  <button
                    onClick={() => {
                      setQuery('');
                      setCategory('All products');
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
              <div className="catalog-end">
                <span>YOU'VE REACHED THE END</span>
                <span>MORE GOOD THINGS COMING SOON ✳</span>
              </div>
            </div>
          </div>
          </>}

        </section>

      </>}</main>
      {customerRoute !== 'catalogue' && Boolean(accountUser) && !adminAllowed && !adminRoute && catalogueAppearance.showBottomNav!==false && <nav className="lx-store-bottom-nav" aria-label="Store navigation">
        <button type="button" className={customerRoute==='home'?'active':''} aria-current={customerRoute==='home'?'page':undefined} onClick={()=>navigateCustomer('home')}><Home size={18}/><small>Home</small></button>
        <button type="button" className={customerRoute==='catalogue'?'active':''} aria-current={customerRoute==='catalogue'?'page':undefined} onClick={()=>navigateCustomer('catalogue')}><Package size={18}/><small>Catalogue</small></button>
        <button type="button" className={customerRoute==='cart'?'active':''} aria-current={customerRoute==='cart'?'page':undefined} onClick={()=>navigateCustomer('cart')}><ShoppingBag size={18}/><small>Cart {cartCount>0?'('+cartCount+')':''}</small></button>
        {accountUser ? <><button type="button" className={customerRoute==='orders'?'active':''} aria-current={customerRoute==='orders'?'page':undefined} onClick={()=>navigateCustomer('orders')}><History size={18}/><small>Orders</small></button><button type="button" className={customerRoute==='account'?'active':''} aria-current={customerRoute==='account'?'page':undefined} onClick={()=>navigateCustomer('account')}><UserRound size={18}/><small>Account</small></button></> : <button type="button" onClick={()=>{setAuthMode('signin');setAuthError('');setAuthOpen(true);}}><UserRound size={18}/><small>Sign In</small></button>}
      </nav>}

      {customerRoute !== 'catalogue' && catalogueAppearance.showFooter!==false && <footer id="footer" className="lx-site-footer">
        <div className="lx-footer-main">
          <div className="lx-footer-brand">
            <a className="lx-footer-logo" href="#home" aria-label="Go to LogifyX homepage" onClick={(event) => { event.preventDefault(); window.history.replaceState(null, "", "#home"); document.getElementById("home")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
              <img src="/logifyx-official.png" alt="LogifyX Digital Marketplace" />
            </a>
            <p>Built for customers in Nigeria and beyond.</p>
          </div>
          <nav className="lx-footer-links" aria-label="Services"><h3>Services</h3><a href="#categories">All Services</a><a href="#shop">Marketplace</a><a href="#featured-offers">Featured Offers</a></nav>
          <nav className="lx-footer-links" aria-label="Company"><h3>Company</h3><a href="/about">About LogifyX</a><a href="/contact">Contact</a></nav>
          <nav className="lx-footer-links" aria-label="Support"><h3>Support</h3><a href="/faqs">FAQs</a><a href="/#help-centre">Help Centre</a><a href="https://wa.me/2348109441124?text=Hello%20LogifyX%20Support%2C%20I%20need%20assistance." target="_blank" rel="noopener noreferrer">WhatsApp</a><a href="#footer" onClick={(event) => { event.preventDefault(); setWalletTab(false); setSupportTab(true); if (accountUser) setAccountOpen(true); else { setAuthMode('signin'); setAuthError('Please sign in to start a live chat with LogifyX support.'); setAuthOpen(true); } }}>Live Chat</a></nav>
          <nav className="lx-footer-links" aria-label="Policies"><h3>Policies</h3><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/refund-policy">Refund Policy</a></nav>
        </div>
        <div className="lx-footer-bottom"><span>{catalogueAppearance.footerCopyright || '© 2026 LOGIFYX. ALL RIGHTS RESERVED.'}</span></div>
      </footer>}

      {activeQuickLink && (
        <Suspense fallback={<section role='status' style={{ position: 'fixed', inset: 0, zIndex: 10001, background: '#fff', padding: 24 }}>Loading service catalogue…</section>}><ServicePanel
          key={activeQuickLink.title}
          isPage={socialLogsPage && activeQuickLink.title === 'Social Logs'}
          isLoggedIn={Boolean(accountUser)}
          onPurchaseLogs={purchaseSocialLog}
          title={activeQuickLink.title}
          detail={activeQuickLink.detail}
          onClose={() => { setActiveQuickLink(null); if (socialLogsPage) { window.history.pushState({}, '', '/'); setSocialLogsPage(false); } }}
          onRequireLogin={() => {
            setActiveQuickLink(null);
            if (accountUser) { setWalletTab(false); setSupportTab(false); setAccountOpen(true); }
            else { setAuthMode('signin'); setAuthOpen(true); }
          }}
          onSupport={(serviceType) => {
            if (serviceType) setInitialSupportMessage('Hello LogifyX team, I am interested in ' + activeQuickLink.title + ': ' + serviceType + '. Please share the requirements and quotation.');
            setActiveQuickLink(null); setWalletTab(false); setSupportTab(true);
            if (accountUser) setAccountOpen(true);
            else { setAuthMode('signin'); setAuthOpen(true); }
          }}
        /></Suspense>
      )}
      {selectedProduct && (
        <div className="drawer-backdrop lx-panel-backdrop" role="presentation" onClick={() => setSelectedProduct(null)}>
          <section className="lx-service-panel lx-product-panel" role="dialog" aria-modal="true" aria-labelledby="lx-product-title" onClick={event => event.stopPropagation()}>
            <button className="lx-panel-close" type="button" onClick={() => setSelectedProduct(null)} aria-label="Close product details"><X size={20}/></button>
            <span className="lx-panel-eyebrow">PRODUCT DETAILS</span>{catalogueAppearance.showProductName!==false && <h2 id="lx-product-title">{selectedProduct.name}</h2>}{catalogueAppearance.showDescription!==false && <p>{selectedProduct.description}</p>}
            {catalogueAppearance.showPrice!==false && <div className="lx-product-price">{selectedProduct.pricingPending ? 'Pricing being confirmed' : money(selectedProduct.price)}{catalogueAppearance.showOldPrice!==false && selectedProduct.oldPrice ? <del>{money(selectedProduct.oldPrice)}</del> : null}</div>}
            {catalogueAppearance.showBuyButton!==false && (selectedProduct.pricingPending ? <span className="product-out-of-stock">Purchasing unavailable while pricing is confirmed</span> : selectedProduct.availableStock === undefined || Number(selectedProduct.availableStock) < 1 ? <span className="product-out-of-stock">{catalogueAppearance.outOfStockText||'Out of stock'}</span> : <button className="lx-panel-primary" onClick={() => { addToCart(selectedProduct.id); setSelectedProduct(null); navigateCustomer('cart'); }}>{catalogueAppearance.buyButtonText||'Add to cart'} <ShoppingBag size={16}/></button>)}
          </section>
        </div>
      )}
      {authOpen && (
        <div className="drawer-backdrop" role="presentation" onClick={() => setAuthOpen(false)} style={{ zIndex: 1200 }}>
          <section role="dialog" aria-modal="true" aria-labelledby="lx-auth-title" onClick={event => event.stopPropagation()} style={{ width: 'min(440px, calc(100% - 32px))', margin: 'auto', padding: 28, borderRadius: 20, background: '#fff', boxShadow: '0 24px 80px rgba(5,18,38,.28)' }}>
            <button type="button" onClick={() => {setAuthOpen(false);setRecoveryMode(null);}} aria-label="Close account dialog" style={{ float: 'right', border: 0, background: 'transparent', fontSize: 24, cursor: 'pointer' }}>×</button>
            <span style={{ color: '#b58b43', fontSize: 11, letterSpacing: '.16em', fontWeight: 800 }}>LOGIFYX ACCOUNT</span>
            <h2 id="lx-auth-title" style={{ color: '#102746', margin: '8px 0' }}>{recoveryMode === 'request' ? 'Reset your password' : recoveryMode === 'complete' ? 'Choose a new password' : authMode === 'signin' ? 'Welcome back' : 'Create your account'}</h2>
            <p style={{ color: '#68778b', margin: '0 0 22px', fontSize: 14 }}>{recoveryMode === 'request' ? 'Enter your account email. We will email you a 6-digit reset code.' : recoveryMode === 'complete' ? 'Enter the 6-digit code from your email, then choose a new password.' : 'Sign in to manage orders, wallet and digital purchases.'}</p>
            {recoveryMode === 'request' ? (
              <form onSubmit={submitPasswordRecovery} style={{ display: 'grid', gap: 12 }}>
                <input required type="email" autoComplete="email" value={authEmail} onChange={event => setAuthEmail(event.target.value)} placeholder="Registered email address" style={{ padding: 13, border: '1px solid #d8e0e9', borderRadius: 10 }} />
                <button disabled={authBusy} type="submit" style={{ padding: 14, border: 0, borderRadius: 10, background: '#102746', color: '#fff', fontWeight: 700, cursor: authBusy ? 'wait' : 'pointer', touchAction: 'manipulation', minHeight: 48 }}>{authBusy ? 'Sending…' : 'Send reset code'}</button>
                <button type="button" onClick={() => setRecoveryMode(null)} style={{ border: 0, background: 'none', color: '#a77b32' }}>Back to sign in</button>
              </form>
            ) : recoveryMode === 'complete' ? (
              <form onSubmit={finishPasswordRecovery} style={{ display: 'grid', gap: 12 }}>
                <input required type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={recoveryCode} onChange={event => setRecoveryCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code from your email" style={{ padding: 13, border: '1px solid #d8e0e9', borderRadius: 10 }} />
                <div className="lx-password-field"><input required type={showRecoveryPassword ? 'text' : 'password'} minLength={8} autoComplete="new-password" value={recoveryPassword} onChange={event => setRecoveryPassword(event.target.value)} placeholder="New password (at least 8 characters)" /><button type="button" aria-label={showRecoveryPassword ? 'Hide new password' : 'Show new password'} onClick={() => setShowRecoveryPassword(value => !value)}>{showRecoveryPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
                <div className="lx-password-field"><input required type={showRecoveryConfirm ? 'text' : 'password'} minLength={8} autoComplete="new-password" value={recoveryConfirm} onChange={event => setRecoveryConfirm(event.target.value)} placeholder="Confirm new password" /><button type="button" aria-label={showRecoveryConfirm ? 'Hide confirmation password' : 'Show confirmation password'} onClick={() => setShowRecoveryConfirm(value => !value)}>{showRecoveryConfirm ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
                <button disabled={authBusy} type="submit" style={{ padding: 14, border: 0, borderRadius: 10, background: '#102746', color: '#fff', fontWeight: 700 }}>{authBusy ? 'Updating…' : 'Update password'}</button>
              </form>
            ) : (
              <>
                <form onSubmit={submitAuth} style={{ display: 'grid', gap: 12 }}>
                  {authError && <p role="alert" aria-live="assertive" style={{ margin: 0, padding: '11px 13px', borderRadius: 10, border: '1px solid #f0c4c4', background: '#fff4f4', color: '#a32626', fontSize: 13, lineHeight: 1.45 }}>{authError}</p>}
                  {authMode === 'signup' && <input required autoComplete="name" value={authName} onChange={event => setAuthName(event.target.value)} placeholder="Full name" style={{ padding: 13, border: '1px solid #d8e0e9', borderRadius: 10 }} />}
                  <input required type="email" autoComplete="email" value={authEmail} onChange={event => { setAuthError(''); setAuthEmail(event.target.value); }} placeholder="Email address" style={{ padding: 13, border: '1px solid #d8e0e9', borderRadius: 10 }} />
                  <div className="lx-password-field"><input required type={showAuthPassword ? 'text' : 'password'} {...(authMode === 'signup' ? { minLength: 8 } : {})} autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'} value={authPassword} onChange={event => { setAuthError(''); setAuthPassword(event.target.value); }} placeholder={authMode === 'signin' ? "Password" : "Password (at least 8 characters)"} /><button type="button" aria-label={showAuthPassword ? 'Hide password' : 'Show password'} onClick={() => setShowAuthPassword(value => !value)}>{showAuthPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
                  {authMode === 'signin' && <button type="button" onClick={() => setRecoveryMode('request')} style={{ justifySelf: 'end', border: 0, background: 'none', color: '#a77b32', fontWeight: 700, cursor: 'pointer' }}>Forgot password?</button>}
                  <button disabled={authBusy} type="submit" style={{ padding: 14, border: 0, borderRadius: 10, background: '#102746', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{authBusy ? 'Please wait…' : authMode === 'signin' ? 'Sign in securely' : 'Create account'}</button>
                </form>
                <p style={{ textAlign: 'center', color: '#68778b', fontSize: 13, margin: '18px 0 0' }}>
                  {authMode === 'signin' ? 'New to LogifyX?' : 'Already have an account?'}{' '}
                  <button type="button" onClick={() => { setAuthError(''); setAuthMode(authMode === 'signin' ? 'signup' : 'signin'); }} style={{ border: 0, background: 'none', color: '#a77b32', fontWeight: 700, cursor: 'pointer' }}>{authMode === 'signin' ? 'Create account' : 'Sign in'}</button>
                </p>
              </>
            )}
          </section>
        </div>
      )}
      {pendingOrder && (
        <div className="drawer-backdrop" style={{ zIndex: 1400 }} onClick={() => setPendingOrder(null)}>
          <section role="dialog" aria-modal="true" aria-labelledby="lx-opay-title" onClick={event => event.stopPropagation()} style={{ width: 'min(480px, calc(100% - 28px))', maxHeight: '90vh', overflowY: 'auto', margin: 'auto', padding: 25, borderRadius: 20, background: '#fff', color: '#102746', boxShadow: '0 24px 80px rgba(5,18,38,.3)' }}>
            <button type="button" onClick={() => setPendingOrder(null)} aria-label="Close transfer details" style={{ float: 'right', border: 0, background: 'transparent', fontSize: 24, cursor: 'pointer' }}>×</button>
            <span style={{ color: '#b58b43', fontSize: 11, letterSpacing: '.16em', fontWeight: 800 }}>LOGIFYX · MANUAL BANK TRANSFER</span>
            <h2 id="lx-opay-title" style={{ margin: '8px 0' }}>Complete your payment</h2>
            <p style={{ color: '#68778b', fontSize: 14 }}>Transfer the exact amount below. Keep your OPay receipt; you will need its transfer reference.</p>
            <div style={{ background: '#f5f7fa', border: '1px solid #e3e8ef', borderRadius: 13, padding: 16, display: 'grid', gap: 10 }}>
              <div><small style={{ color: '#68778b' }}>Bank</small><b style={{ display: 'block' }}>{pendingOrder.bank.bankName}</b></div>
              <div><small style={{ color: '#68778b' }}>Account name</small><b style={{ display: 'block' }}>{pendingOrder.bank.accountName}</b></div>
              <div><small style={{ color: '#68778b' }}>Account number</small><b style={{ display: 'block', fontSize: 20, letterSpacing: 1 }}>{pendingOrder.bank.accountNumber}</b></div>
              <div><small style={{ color: '#68778b' }}>Exact amount</small><b style={{ display: 'block', fontSize: 24, color: '#a77b32' }}>{money(pendingOrder.amount / 100)}</b></div>
              <div><small style={{ color: '#68778b' }}>Order reference</small><b style={{ display: 'block', overflowWrap: 'anywhere' }}>{pendingOrder.reference}</b></div>
            </div>
            <label style={{ display: 'grid', gap: 7, marginTop: 16, fontSize: 13, fontWeight: 700 }}>OPay transfer reference
              <input value={transferReference} onChange={event => setTransferReference(event.target.value)} placeholder="Enter reference shown on your receipt" style={{ padding: 13, border: '1px solid #d8e0e9', borderRadius: 10, fontWeight: 400 }} />
            </label>
            <button type="button" disabled={checkoutBusy || transferReference.trim().length < 4} onClick={() => void submitTransferReference()} style={{ width: '100%', marginTop: 14, padding: 14, border: 0, borderRadius: 10, background: '#102746', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{checkoutBusy ? 'Submitting…' : 'I have transferred — submit reference'}</button>
            <p style={{ color: '#68778b', fontSize: 12, lineHeight: 1.5, marginBottom: 0 }}>Submitting a reference does not confirm payment. Your order stays pending until LogifyX verifies the funds received in OPay.</p>
          </section>
        </div>
      )}
      {accountOpen && accountUser && <Suspense fallback={<section role='status' style={{ position: 'fixed', inset: 0, zIndex: 10001, background: '#fff', padding: 24 }}>Loading your account…</section>}><AccountDashboard key={accountInitialTab} user={accountUser} initialSupportMessage={initialSupportMessage} initialTab={supportTab ? 'support' : walletTab ? 'wallet' : accountInitialTab} onOpenService={(title) => { const service = quickLinks.find(item => item.title === title); if (service) { setAccountOpen(false); setWalletTab(false); setSupportTab(false); setActiveQuickLink(service); } }} onClose={() => { setAccountOpen(false); setWalletTab(false); setSupportTab(false); navigateCustomer('home'); }} /></Suspense>}
      {notice && (
        <div className="toast">
          <Check size={16} /> {notice}
        </div>
      )}
      {cartOpen && (
        <div className="drawer-backdrop" onClick={() => navigateCustomer('catalogue')}>
          <aside className="cart-drawer" onClick={e => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <span>YOUR SELECTION</span>
                <h2>
                  Shopping bag <i>({cartCount})</i>
                </h2>
              </div>
              <button aria-label="Close bag" onClick={() => navigateCustomer('catalogue')}>
                <X />
              </button>
            </div>
            {cartItems.length ? (
              <>
                <div className="cart-list">
                  {cartItems.map(p => (
                    <div className="cart-row" key={p.id}>
                      <div className={'cart-thumb visual-' + p.tone}>
                        <p>{p.tag}</p>
                      </div>
                      <div className="cart-detail">
                        <b>{p.name}</b>
                        <strong>{money(p.price)}</strong>
                        <div className="quantity">
                          <button
                            aria-label="Decrease quantity"
                            onClick={() => changeQty(p.id, -1)}
                          >
                            <Minus size={12} />
                          </button>
                          <span>{cart[p.id]}</span>
                          <button
                            aria-label="Increase quantity"
                            onClick={() => changeQty(p.id, 1)}
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="cart-summary">
                  <div>
                    <span>Subtotal</span>
                    <b>{money(subtotal)}</b>
                  </div>
                  <small>
                    Enter your email to receive your order confirmation. Pay by OPay bank transfer. Orders are fulfilled only after payment is verified.
                  </small>
                  <label className="checkout-email-label">
                    Email address
                    <input
                      type="email"
                      value={checkoutEmail}
                      onChange={event => setCheckoutEmail(event.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                    />
                  </label>
                  <button
                    className="button button-gold checkout-button"
                    onClick={beginCheckout}
                    disabled={checkoutBusy || !cartItems.length}
                  >
                    {checkoutBusy ? 'Preparing order…' : 'Continue to OPay transfer'} <ArrowRight size={16} />
                  </button>
                </div>
              </>
            ) : (
              <div className="cart-empty">
                <BadgeCheck size={36} style={{ color: accountUser ? "#198754" : "#8793a4" }} />
                <>
                  <h3>Your shopping bag is empty.</h3>
                  <p>Add a product to your bag to see its quantity, total and checkout options here.</p>
                </>
                <button
                  className="button button-gold"
                  onClick={() => navigateCustomer('catalogue')}
                >
                  Explore products
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
      {!adminRoute && !accountOpen && !authOpen && !activeQuickLink && !cartOpen && (
        <div className="lx-floating-support" aria-label="LogifyX customer support">
          <button type="button" className="lx-floating-support-chat" onClick={() => {
            setWalletTab(false);
            setSupportTab(true);
            if (accountUser) setAccountOpen(true);
            else {
              setAuthMode('signin');
              setAuthError('Please sign in to start a live chat with LogifyX support.');
              setAuthOpen(true);
            }
          }}>
            <Headphones size={19} strokeWidth={2.2} />
            <span>Live Chat</span>
          </button>
          <a className="lx-floating-support-whatsapp" href="https://wa.me/2348109441124?text=Hello%20LogifyX%20Support%2C%20I%20need%20assistance." target="_blank" rel="noopener noreferrer" aria-label="Chat with LogifyX on WhatsApp">
            <MessageCircle size={19} strokeWidth={2.2} />
            <span>WhatsApp</span>
          </a>
        </div>
      )}
    </div>
  );
}

export default App;