import { useEffect, useMemo, useRef, useState } from 'react';
import './storefront-footer.css';
import { api } from './api';
import { getCurrentUser, signIn, signUp, signOut } from './appwrite';
import AccountDashboard from './AccountDashboard';
import ServicePanel from './ServicePanel';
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
  Globe,
  Radio,
  Shield,
  Clock3,
} from 'lucide-react';

type HomepageBanner = { id:string; title:string; description:string; imageUrl:string; alt:string; buttonText:string; destinationUrl:string; active:boolean; order:number };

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
  { title: 'Social Logs', description: 'View social media logs', icon: Shield, detail: 'Browse the Social Media Logs marketplace for supplier-listed profiles with product details, availability and Naira pricing. Only authorised, transferable products will be listed.' },
  { title: 'Support', description: 'Get help from our team', icon: LifeBuoy, detail: 'Contact LogifyX support and follow up on a question or order.' },
  { title: 'Telegram Stars', description: 'Manage Telegram star credits', icon: Star, detail: 'Explore Telegram Stars options and availability.' },
  { title: 'eSIM', description: 'Activate eSIM instantly', icon: Globe, detail: 'Choose a supported destination and explore available eSIM plans.' },
  { title: 'Temporary SMS', description: 'Receive temporary SMS codes', icon: Radio, detail: 'Choose a supported country and service to request a temporary SMS number.' },
  { title: 'Rentals', description: 'Rent virtual services on demand', icon: Clock3, detail: 'Explore longer-term virtual number rental options.' },
  { title: 'Proxies', description: 'Secure proxies for browsing', icon: Shield, detail: 'Explore proxy locations and connection options.' },
];

function App() {
  const [products, setProducts] = useState<Product[]>(defaultProducts);
  const [logsParents, setLogsParents] = useState<LogsParentCategory[]>([]);
  const [logsCategories, setLogsCategories] = useState<LogsCategory[]>([]);
  const [logsSelectedParent, setLogsSelectedParent] = useState<number | null>(null);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState('');
  const [category, setCategory] = useState('All products');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('featured');
  useEffect(() => {
    let active = true;
    setLogsLoading(true);
    Promise.all([
      api.get<{success:boolean;data:LogsParentCategory[]}>('/api/xclusiveplugs/logs-parent-categories'),
      api.get<{success:boolean;data:LogsCategory[]}>('/api/xclusiveplugs/logs-categories'),
    ]).then(([parents,categories]) => {
      if (!active) return;
      setLogsParents(Array.isArray(parents.data?.data) ? parents.data.data : []);
      setLogsCategories(Array.isArray(categories.data?.data) ? categories.data.data : []);
      setLogsError('');
    }).catch(() => {
      if (active) setLogsError('LogifyX catalogue is temporarily unavailable. Please try again shortly.');
    }).finally(() => { if (active) setLogsLoading(false); });
    const purchaseSocialLog = async (item: LogsCategory) => {
    if (!accountUser) {
      setNotice('Please sign in or create an account before purchasing Social Logs.');
      setAccountOpen(true);
      return;
    }
    if (logsPurchaseBusy || item.available_quantity < 1) return;
    const quantity = Math.max(1, Math.min(100, Math.floor(logsQuantity)));
    const requestScope = item.id + ':' + quantity;
    const storageKey = 'logifyx:logs-request:' + accountUser.userId + ':' + requestScope;
    let idempotencyKey = logsRequestKeys.current[requestScope];
    if (!idempotencyKey) {
      try { idempotencyKey = window.sessionStorage.getItem(storageKey) || ''; } catch { /* session storage may be unavailable */ }
    }
    if (!idempotencyKey) {
      const bytes = new Uint8Array(12);
      window.crypto.getRandomValues(bytes);
      idempotencyKey = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
      try { window.sessionStorage.setItem(storageKey, idempotencyKey); } catch { /* keep in-memory idempotency protection */ }
    }
    logsRequestKeys.current[requestScope] = idempotencyKey;
    setLogsPurchaseBusy(true);
    setLogsPurchaseNotice('');
    setLogsDelivery(null);
    try {
      const result = await api.post('/api/xclusiveplugs/logs-purchase', {
        category_id: item.id,
        quantity,
        idempotency_key: idempotencyKey,
      });
      if (result.data?.status === 'pending_reconciliation') {
        setLogsPurchaseNotice(result.data.message || 'Your order is being reconciled. Do not submit it again.');
      } else {
        setLogsPurchaseNotice('Purchase completed. Your delivery is shown securely below.');
        setLogsDelivery(Array.isArray(result.data?.delivery) ? result.data.delivery : []);
        delete logsRequestKeys.current[requestScope];
        try { window.sessionStorage.removeItem(storageKey); } catch { /* ignore unavailable storage */ }
      }
    } catch (error) {
      setLogsPurchaseNotice(error instanceof Error ? error.message : 'The purchase could not be confirmed. Check order history before trying again.');
    } finally {
      setLogsPurchaseBusy(false);
    }
  };

  return () => { active = false; };
  }, []);
  const visibleLogs = logsSelectedParent === null ? logsCategories : logsCategories.filter(item => item.parent_category?.id === logsSelectedParent);
  const [selectedLogId, setSelectedLogId] = useState<number | null>(null);
  const [logsQuantity, setLogsQuantity] = useState(1);
  const [logsPurchaseBusy, setLogsPurchaseBusy] = useState(false);
  const [logsPurchaseNotice, setLogsPurchaseNotice] = useState('');
  const [logsDelivery, setLogsDelivery] = useState<unknown[] | null>(null);
  const logsRequestKeys = useRef<Record<string, string>>({});

  const [cart, setCart] = useState<Record<number, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [checkoutEmail, setCheckoutEmail] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<{ reference: string; amount: number; bank: { bankName: string; accountName: string; accountNumber: string } } | null>(null);
  const [transferReference, setTransferReference] = useState('');
  const [accountUser, setAccountUser] = useState<{ userId: string; email?: string; name?: string; role?: string } | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [walletTab, setWalletTab] = useState(false);
  const [supportTab, setSupportTab] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false);
  const [showRecoveryConfirm, setShowRecoveryConfirm] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState<'request' | 'complete' | null>(null);
  const [recoveryTokenId, setRecoveryTokenId] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoverySecret, setRecoverySecret] = useState('');
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryConfirm, setRecoveryConfirm] = useState('');
  const [activeQuickLink, setActiveQuickLink] = useState<(typeof quickLinks)[number] | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [homepageBanners, setHomepageBanners] = useState<HomepageBanner[]>([]);
  const [activeBanner, setActiveBanner] = useState(0);

  useEffect(() => {
    api.get('/api/banners').then(({ data }) => setHomepageBanners(Array.isArray(data.banners) ? data.banners : [])).catch(() => setHomepageBanners([]));
    getCurrentUser().then(setAccountUser).catch(() => setAccountUser(null));
    api.get('/api/products').then(({ data }) => {
      if (Array.isArray(data.products)) setProducts(data.products.map((item: Record<string, unknown>) => {
        const base = defaultProducts.find(product => product.id === Number(item.id)) ?? defaultProducts[0];
        return { ...base, ...item, id: Number(item.id), price: Number(item.price), oldPrice: Number(item.oldPrice) || undefined, icon: base.icon } as Product;
      }));
    }).catch(() => setProducts(defaultProducts));
  }, []);

  useEffect(() => {
    if (homepageBanners.length < 2) return;
    const timer = window.setInterval(() => setActiveBanner(current => (current + 1) % homepageBanners.length), 5000);
    return () => window.clearInterval(timer);
  }, [homepageBanners.length]);

  const openAccount = async () => {
    if (accountUser) { setAccountOpen(true); return; }
    setAuthMode('signin');
    setAuthOpen(true);
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      setAccountUser(null);
      // Clear any in-memory Social Logs credentials before another account can use this browser session.
      setLogsDelivery(null);
      setLogsPurchaseNotice('');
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
  const submitAuth = async (event: React.FormEvent) => {    event.preventDefault();
    setAuthBusy(true);
    try {
      const user = authMode === 'signup'
        ? await signUp(authName, authEmail, authPassword)
        : await signIn(authEmail, authPassword);
      setAccountUser(user);
      setAuthOpen(false);
      setAuthPassword('');
      setAccountOpen(true);
      setNotice(authMode === 'signup' ? 'Your LogifyX account has been created.' : 'You are signed in.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Authentication failed. Please check your details.');
    } finally {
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
      if (!data.reference || !data.bank || !Number.isSafeInteger(data.amount)) throw new Error('Order details were not returned. Please try again.');
      setPendingOrder(data);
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

  const categories = useMemo(() => [{ name: 'All products', icon: ShoppingBag, count: String(products.length).padStart(2, '0') }, ...Array.from(new Set(products.map(p => p.category))).map(name => ({ name, icon: Box, count: String(products.filter(p => p.category === name).length).padStart(2, '0') }))], [products]);

  const filtered = useMemo(() => {
    let list = products.filter(
      p => p.published !== false &&
        (category === 'All products' || p.category === category) &&
        (p.name.toLowerCase().includes(query.toLowerCase()) ||
          p.description.toLowerCase().includes(query.toLowerCase()))
    );
    if (sort === 'az') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'za') list = [...list].sort((a, b) => b.name.localeCompare(a.name));
    if (sort === 'rating') list = [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [category, query, sort]);

  const cartCount = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  const cartItems = products.filter(p => cart[p.id]);
  const subtotal = cartItems.reduce((sum, p) => sum + p.price * cart[p.id], 0);

  const addToCart = (id: number) => {
    setCart(current => ({ ...current, [id]: (current[id] || 0) + 1 }));
    setNotice('Added to your bag');
    window.setTimeout(() => setNotice(''), 1800);
  };

  const changeQty = (id: number, amount: number) => {
    setCart(current => {
      const next = { ...current, [id]: (current[id] || 0) + amount };
      if (next[id] <= 0) delete next[id];
      return next;
    });
  };

  return (
    <div className="site-shell">

      <div className="announcement"><span><ShieldCheck size={14}/> Secure • Fast • Reliable</span><span className="announcement-right">{accountUser ? <><button onClick={openAccount}><UserRound size={14}/> Account</button><i>|</i><button onClick={() => void handleSignOut()}><LogOut size={14}/> Sign Out</button></> : <><button onClick={() => {setAuthMode('signin');setAuthOpen(true);}}><UserRound size={14}/> Sign In</button><i>|</i><button onClick={() => {setAuthMode('signup');setAuthOpen(true);}}>Register</button></>}</span></div>
      <header className="header lx-approved-header">
        <a className="brand" href="#home" aria-label="Go to LogifyX homepage" onClick={(event) => { event.preventDefault(); setMobileOpen(false); window.history.replaceState(null, "", "#home"); document.getElementById("home")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><img src="/logifyx-logo.svg" alt="LogifyX — Your Trusted Digital Marketplace" style={{ display: "block", width: "min(230px, 42vw)", height: 64, objectFit: "contain" }} /></a>
        <nav className={mobileOpen ? 'nav nav-open' : 'nav'}>
          <a className="nav-home" href="#home" onClick={() => setMobileOpen(false)}>Home</a>
          <a href="#categories" onClick={() => setMobileOpen(false)}>Services⌄</a>
          <a href="#shop" onClick={() => setMobileOpen(false)}>Shop⌄</a>
          <a href="#customer-care" onClick={() => setMobileOpen(false)}>Support</a>
          <a href="#about" onClick={() => setMobileOpen(false)}>About</a>
          <a href="#footer" onClick={() => setMobileOpen(false)}>Contact</a>
        </nav>
        <div className="header-actions">
          <label className="header-search"><input value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' }); }} placeholder="Search services..." aria-label="Search services"/><Search size={18}/></label>
          <button className="bag-button" aria-label="Open cart" onClick={() => setCartOpen(true)}><ShoppingBag size={18}/><b>{cartCount}</b></button>
          <button className="header-account-main" aria-label={accountUser ? "Open customer dashboard" : "Sign in to your account"} onClick={() => { if (accountUser) openAccount(); else { setAuthMode('signin'); setAuthOpen(true); } }}>
            <UserRound size={20}/><span>{accountUser ? 'Account' : 'Sign In'}</span>
          </button>
          <button className="mobile-menu" aria-label="Toggle menu" onClick={() => setMobileOpen(!mobileOpen)}>{mobileOpen ? <X/> : <Menu/>}</button>
        </div>
      </header>
      <main>
        <section className="storefront-overview" id="home">
          <div className="approved-hero">
            <div className="approved-hero-copy"><div className="storefront-kicker">WELCOME TO</div>
              <h1>LOGIFY<span className="hero-x">X</span></h1><h2>Your Trusted Digital Marketplace</h2>
              <p>Get the best digital services, fast, secure<br/> and reliable — all in one place.</p>
              
              <a className="welcome-cta" href="#shop">Shop Now <ArrowRight size={18}/></a>
            </div>
            <div className="approved-hero-art" aria-label="Digital shopping illustration">
              <div className="hero-orbit orbit-one"></div><div className="hero-orbit orbit-two"></div>
              <div className="hero-cart"><ShoppingBag size={150}/><span className="hero-app app-instagram">◎</span><span className="hero-app app-facebook">f</span><span className="hero-app app-google">G</span><span className="hero-app app-discord">◉</span><span className="hero-app app-mail"><Package size={27}/></span></div>
              <div className="hero-deal-seal">✦<b>BEST<br/>DEALS</b><small>ALWAYS</small></div>
            </div>
          </div>
          <div className="hero-dots"><b/><i/><i/></div>
          {homepageBanners.length > 0 && <section className="lx-ad-slider" aria-label="LogifyX promotions">
            <div className="lx-ad-track" style={{ transform: `translateX(-${activeBanner * 100}%)` }}>
              {homepageBanners.map((banner, index) => <a className="lx-ad-slide" key={banner.id} href={banner.destinationUrl || '#categories'} aria-label={banner.title} style={{ background: ['linear-gradient(115deg,#08183f,#1a3c82 65%,#c18b20)','linear-gradient(115deg,#13204a,#5a337d 65%,#b68a2b)','linear-gradient(115deg,#071c39,#14606b 65%,#c18b20)','linear-gradient(115deg,#101b45,#7a3b4e 65%,#d49a25)'][index % 4] }}>
                {banner.imageUrl && <img src={banner.imageUrl} alt={banner.alt || banner.title} />}
                <div className="lx-ad-copy"><span>LOGIFYX FEATURED OFFER</span><h2>{banner.title}</h2>{banner.description && <p>{banner.description}</p>}<b>{banner.buttonText || 'Explore now'} <ArrowRight size={16}/></b></div>
              </a>)}
            </div>
            {homepageBanners.length > 1 && <><button className="lx-ad-arrow prev" onClick={() => setActiveBanner(i => (i - 1 + homepageBanners.length) % homepageBanners.length)} aria-label="Previous banner">‹</button><button className="lx-ad-arrow next" onClick={() => setActiveBanner(i => (i + 1) % homepageBanners.length)} aria-label="Next banner">›</button><div className="lx-ad-dots">{homepageBanners.map((banner,i)=><button key={banner.id} className={i===activeBanner?'active':''} onClick={()=>setActiveBanner(i)} aria-label={`Show banner ${i+1}`}/>)}</div></>}
          </section>}
          <section className="lx-quick-links" aria-labelledby="lx-quick-links-title">
            <div className="lx-quick-heading"><h2 id="lx-quick-links-title">Quick Links</h2><p>Access all tools and services quickly</p></div>
            <div className="lx-quick-grid">{quickLinks.map(item => { const Icon = item.icon; return <button className="lx-quick-card" key={item.title} onClick={() => {
              if (item.title === 'Social Logs') { document.getElementById('social-logs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
              if (['Number History','Order History','Account History'].includes(item.title)) {
                if (accountUser) setAccountOpen(true); else { setAuthMode('signin'); setAuthOpen(true); }
                return;
              }
              setActiveQuickLink(item);
            }}><span className="lx-quick-icon"><Icon size={19}/></span><span className="lx-quick-copy"><b>{item.title}</b><small>{item.description}</small></span><ChevronRight className="lx-quick-arrow" size={17}/></button>; })}</div>
          </section>
          <section id="social-logs" aria-labelledby="social-logs-title" style={{ scrollMarginTop: 28, margin: '30px 0 36px', padding: 'clamp(22px,4vw,36px)', borderRadius: 22, background: 'linear-gradient(120deg,#081a3d,#173a70 72%,#8c681e)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 22, flexWrap: 'wrap' }}>
            <div style={{ maxWidth: 650 }}>
              <span style={{ color: '#e6bd62', fontSize: 11, fontWeight: 800, letterSpacing: 1.5 }}>LOGIFYX MARKETPLACE</span>
              <h2 id="social-logs-title" style={{ margin: '8px 0', fontSize: 'clamp(22px,3vw,30px)' }}>Social Media Logs</h2>
              <p style={{ margin: 0, color: 'rgba(255,255,255,.82)', lineHeight: 1.65 }}>Browse supplier categories, current availability and live Naira prices. Orders will be fulfilled by the supplier after checkout is connected and tested.</p>
            </div>
            <span style={{ border: '1px solid rgba(230,189,98,.7)', borderRadius: 999, padding: '10px 15px', color: '#f4d58f', fontSize: 12, fontWeight: 800 }}>LogifyX catalogue</span>
          </section>
          <section aria-label="Social Logs catalogue" style={{ margin: '0 0 38px' }}>
            <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', marginBottom: 18 }}>
              <button type="button" onClick={() => setLogsSelectedParent(null)} style={{ border: '1px solid #d9deea', borderRadius: 999, padding: '9px 15px', background: logsSelectedParent === null ? '#10264a' : '#fff', color: logsSelectedParent === null ? '#fff' : '#26344d', fontWeight: 700 }}>All categories</button>
              {logsParents.map(parent => <button key={parent.id} type="button" onClick={() => setLogsSelectedParent(parent.id)} style={{ border: '1px solid #d9deea', borderRadius: 999, padding: '9px 15px', background: logsSelectedParent === parent.id ? '#10264a' : '#fff', color: logsSelectedParent === parent.id ? '#fff' : '#26344d', fontWeight: 700 }}>{parent.name}</button>)}
            </div>
            {logsLoading ? <p style={{ color: '#64748b' }}>Loading live Social Logs catalogue…</p> : logsError ? <p role="status" style={{ color: '#a33' }}>{logsError}</p> : visibleLogs.length === 0 ? <p style={{ color: '#64748b' }}>No Social Logs categories are currently available.</p> :
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,230px),1fr))', gap: 15 }}>
                {visibleLogs.map(item => <article key={item.id} style={{ border: '1px solid #e6eaf1', borderRadius: 17, padding: 18, background: '#fff', boxShadow: '0 8px 24px rgba(16,38,74,.05)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span style={{ fontSize: 10, fontWeight: 800, color: '#9a7428', letterSpacing: 1 }}>SOCIAL LOGS</span>
                    <span style={{ fontSize: 11, color: item.available_quantity > 0 ? '#16834a' : '#a33', fontWeight: 700 }}>{item.available_quantity > 0 ? 'In stock' : 'Out of stock'}</span>
                  </div>
                  <h3 style={{ margin: '12px 0 6px', color: '#10264a', fontSize: 17 }}>{item.name}</h3>
                  <p style={{ margin: '0 0 12px', color: '#667085', fontSize: 13, lineHeight: 1.5 }}>{item.description || item.parent_category?.name || 'Supplier-listed digital product'}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 8 }}>
                    <div><small style={{ color: '#667085' }}>Supplier price</small><div style={{ fontSize: 19, fontWeight: 800, color: '#10264a' }}>{money(Number(item.price) || 0)}</div></div>
                    <small style={{ color: '#667085' }}>{item.available_quantity.toLocaleString('en-NG')} available</small>
                  </div>
                  <button type="button" onClick={() => { setSelectedLogId(selectedLogId === item.id ? null : item.id); setLogsQuantity(1); }} style={{ marginTop: 14, width: '100%', border: '1px solid #d9c18a', borderRadius: 10, padding: '10px 12px', background: '#fffaf0', color: '#10264a', fontWeight: 800, cursor: 'pointer' }}>
                    {selectedLogId === item.id ? 'Hide details' : 'View product details'}
                  </button>
                  {selectedLogId === item.id && <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #edf0f5' }}>
                    <div style={{ color: '#667085', fontSize: 12, lineHeight: 1.6 }}>Supplier category ID: {item.id} · Currency: {item.currency || 'NGN'}</div>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 12, color: '#10264a', fontSize: 13, fontWeight: 700 }}>
                      Quantity
                      <input aria-label={'Quantity for ' + item.name} type="number" min="1" max={Math.min(100, Math.max(1, item.available_quantity))} step="1" disabled={item.available_quantity < 1} value={logsQuantity} onChange={event => setLogsQuantity(Math.max(1, Math.min(Math.min(100, Math.max(1, item.available_quantity)), Math.floor(Number(event.target.value) || 1))))} style={{ width: 84, border: '1px solid #d9deea', borderRadius: 8, padding: '8px 10px', color: '#10264a' }} />
                    </label>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, color: '#10264a', fontWeight: 800 }}>
                      <span>Estimated supplier total</span><span>{money((Number(item.price) || 0) * logsQuantity)}</span>
                    </div>
                    <button type="button" disabled={logsPurchaseBusy || item.available_quantity < 1} onClick={() => void purchaseSocialLog(item)} style={{ marginTop: 14, width: '100%', border: 0, borderRadius: 10, padding: '12px 14px', background: logsPurchaseBusy ? '#8793a5' : '#10264a', color: '#fff', fontWeight: 800, cursor: logsPurchaseBusy ? 'wait' : 'pointer' }}>
                      {logsPurchaseBusy ? 'Processing securely…' : 'Purchase with wallet'}
                    </button>
                    {logsPurchaseNotice && <div role="status" style={{ marginTop: 10, padding: 12, borderRadius: 9, background: '#fffaf0', color: '#76551b', fontSize: 12, lineHeight: 1.6 }}>{logsPurchaseNotice}</div>}
                    {logsDelivery && logsDelivery.length > 0 && <div style={{ marginTop: 12, padding: 12, border: '1px solid #d9c18a', borderRadius: 9, background: '#fff' }}>
                      <strong style={{ color: '#10264a', fontSize: 13 }}>Your purchased delivery</strong>
                      {logsDelivery.map((entry, index) => <pre key={index} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 12, color: '#26344a', margin: '10px 0 0' }}>{JSON.stringify(entry, null, 2)}</pre>)}
                    </div>}
                    <p style={{ margin: '10px 0 0', color: '#8a641f', fontSize: 12, lineHeight: 1.6 }}>Live supplier pricing and stock are rechecked at checkout. Your wallet is reserved before the supplier is contacted.</p>
                  </div>}
                </article>)}
              </div>}
          </section>
          <div className="approved-section-heading" id="categories"><h2>Shop by Category</h2><a href="#shop">View All Categories <ArrowRight size={15}/></a></div>
          <div className="approved-category-grid">
            <button onClick={() => {setCategory("All products");document.getElementById("shop")?.scrollIntoView({behavior:"smooth"});}}><span className="category-art art-creative"><Globe/></span><b>Creative Tools</b></button>
            <button onClick={() => {setCategory("All products");document.getElementById("shop")?.scrollIntoView({behavior:"smooth"});}}><span className="category-art art-productivity"><Instagram/></span><b>Productivity</b></button>
            <button onClick={() => {setCategory("All products");document.getElementById("shop")?.scrollIntoView({behavior:"smooth"});}}><span className="category-art art-streaming"><Smartphone/></span><b>Streaming</b></button>
            <button onClick={() => {setCategory("Telegram Premium");document.getElementById("shop")?.scrollIntoView({behavior:"smooth"});}}><span className="category-art art-telegram"><Radio/></span><b>Premium Gifts</b></button>
            <button onClick={() => {setCategory("All products");document.getElementById("shop")?.scrollIntoView({behavior:"smooth"});}}><span className="category-art art-learning"><Shield/></span><b>Learning</b></button>
            <button onClick={() => {setCategory("All products");document.getElementById("shop")?.scrollIntoView({behavior:"smooth"});}}><span className="category-art art-business"><Clock3/></span><b>Business Tools</b></button>
            <button onClick={() => {setCategory("All products");document.getElementById("shop")?.scrollIntoView({behavior:"smooth"});}}><span className="category-art art-services"><Smartphone/></span><b>Digital Services</b></button>
            <button onClick={() => {setCategory("All products");document.getElementById("shop")?.scrollIntoView({behavior:"smooth"});}}><span className="category-art art-more"><Package/></span><b>More Categories</b></button>
          </div>       </section>
        <section className="trust-strip lx-approved-features" id="benefits">
          <div>
            <ShieldCheck />
            <span>
              <b>Secure shopping</b>
              <small>Shop with confidence</small>
            </span>
          </div>
          <div>
            <Zap />
            <span>
              <b>Digital convenience</b>
              <small>Access products with ease</small>
            </span>
          </div>
          <div>
            <BadgeCheck />
            <span>
              <b>Curated selection</b>
              <small>Useful tools, chosen well</small>
            </span>
          </div>
          <div>
            <Headphones />
            <span>
              <b>Helpful support</b>
              <small>We're here to help</small>
            </span>
          </div>
        </section>

        <section className="shop-section" id="shop">
          <div className="section-heading">
            <div>
              <div className="eyebrow dark-eyebrow">
                <span /> FEATURED PRODUCTS
              </div>
              <h2>
                Featured Products
              </h2>
              <p>
                Explore our popular digital products and services.
              </p>
            </div>
            <div className="catalog-note">
              THE CATALOGUE <b>08 LISTINGS</b>
            </div>
          </div>
          <div className="shop-layout">
            <aside className="sidebar">
              <div className="side-title">
                SHOP BY CATEGORIES <span>+</span>
              </div>
              {categories.map(item => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.name}
                    className={
                      category === item.name ? 'category active' : 'category'
                    }
                    onClick={() => setCategory(item.name)}
                  >
                    <Icon size={17} />
                    <span>{item.name}</span>
                    <small>{item.count}</small>
                  </button>
                );
              })}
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
                <a href="#shop">
                  Browse all <ArrowRight size={14} />
                </a>
              </div>
            </aside>
            <div className="catalog">
              <div className="catalog-toolbar">
                <label className="search-box">
                  <Search size={18} />
                  <input
                    id="product-search"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search subscriptions and services..."
                  />
                  <kbd>⌕</kbd>
                </label>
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
              <div className="results-line">
                <span>
                  SHOWING <b>{filtered.length.toString().padStart(2, '0')}</b>{' '}
                  PRODUCTS
                </span>
                <span>{category.toUpperCase()}</span>

              </div>
              {filtered.length ? (
                <div className="product-grid">
                  {filtered.map((product, index) => {
                    const Icon = product.icon;
                    return (
                      <article className="product-card" key={product.id}>
                        <div
                          className={'product-visual visual-' + product.tone}
                        >
                          <span className="product-tag">{product.tag}</span>
                          {product.badge && (
                            <span className="product-badge">
                              {product.badge}
                            </span>
                          )}
                          {product.imageUrl ? <img src={product.imageUrl} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', inset: 0 }} /> : <div className="visual-symbol">
                            <Icon size={43} strokeWidth={1.15} />
                          </div>}
                          <span className="visual-index">
                            LX / 0{index + 1}
                          </span>
                        </div>
                        <div className="product-info">
                          <div className="product-category">
                            {product.category.toUpperCase()}{' '}
                            <span>
                              <Star size={12} fill="currentColor" />{' '}
                              {product.rating}
                            </span>
                          </div>
                          <h3>{product.name}</h3>
                          <p>{product.description}</p>
                          <div className="product-bottom lx-product-bottom"><button type="button" className="lx-view-details" onClick={() => setSelectedProduct(product)} aria-label={`View details for ${product.name}`}>View details <ArrowRight size={14}/></button></div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-state">
                  <Search size={28} />
                  <h3>No matching products</h3>
                  <p>Try another search or choose a different category.</p>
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
        </section>

      </main>


        <section className="lx-customer-care" id="customer-care"><div><span>CUSTOMER CARE</span><h2>Customer Care - Ads and Promotions</h2><p>Need assistance, want to learn more, or have a question about LogifyX? Our team is ready to help.</p></div><div className="lx-care-actions"><button onClick={() => setActiveQuickLink(quickLinks.find(x => x.title === 'Support')!)}>Get Help</button><button onClick={() => setActiveQuickLink({...quickLinks.find(x => x.title === 'Support')!,title:'Learn About',description:'Learn more about LogifyX',detail:'LogifyX brings digital tools and services together in one organised marketplace. Explore the quick links and catalogue to learn what is available.'})}>Learn About</button><button onClick={() => setActiveQuickLink({...quickLinks.find(x => x.title === 'Support')!,title:'Ask Questions',description:'Ask our team a question',detail:'Send your question to the LogifyX support team. Sign in to continue to account support.'})}>Ask Questions</button><button onClick={() => setActiveQuickLink(quickLinks.find(x => x.title === 'Support')!)}>Chat with Us</button></div></section>
      <footer id="footer" className="lx-site-footer">
        <div className="lx-footer-main">
          <div className="lx-footer-brand">
            <a className="brand footer-brand" href="#home" aria-label="Go to LogifyX homepage" onClick={(event) => { event.preventDefault(); window.history.replaceState(null, "", "#home"); document.getElementById("home")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
              <span className="brand-mark">L<span>.</span></span>
              <span className="brand-word">LOGIFY<span>X</span><small>DIGITAL MARKETPLACE</small></span>
            </a>
            <p>Subscriptions, digital services and everyday essentials — brought together in one trusted marketplace.</p>
            <span className="lx-footer-location">Built for customers in Nigeria <b>·</b> Prices in ₦ Naira</span>
          </div>
          <nav className="lx-footer-links" aria-label="Shop links">
            <h3>Explore</h3>
            <a href="#home">Home</a>
            <a href="#categories">Services</a>
            <a href="#shop">Marketplace</a>
            <a href="#social-logs">LogifyX Catalogue</a>
          </nav>
          <nav className="lx-footer-links" aria-label="Customer support links">
            <h3>Customer care</h3>
            <a href="#customer-care">Get support</a>
            <a href="#customer-care" onClick={() => setActiveQuickLink(quickLinks.find(x => x.title === 'Support')!)}>Contact our team</a>
            <a href="#footer" onClick={() => { if (accountUser) setAccountOpen(true); else { setAuthMode('signin'); setAuthOpen(true); } }}>My account</a>
          </nav>
        </div>
        <div className="lx-footer-bottom">
          <span>© 2026 LogifyX. All rights reserved.</span>
          <span>Secure shopping <b>·</b> Made for what’s next ✳</span>
        </div>
      </footer>

      {activeQuickLink && (
        <ServicePanel
          title={activeQuickLink.title}
          detail={activeQuickLink.detail}
          onClose={() => setActiveQuickLink(null)}
          onRequireLogin={() => {
            setActiveQuickLink(null);
            if (accountUser) { setWalletTab(false); setSupportTab(false); setAccountOpen(true); }
            else { setAuthMode('signin'); setAuthOpen(true); }
          }}
          onSupport={() => {
            setActiveQuickLink(null); setWalletTab(false); setSupportTab(true);
            if (accountUser) setAccountOpen(true);
            else { setAuthMode('signin'); setAuthOpen(true); }
          }}
        />
      )}
      {selectedProduct && (
        <div className="drawer-backdrop lx-panel-backdrop" role="presentation" onClick={() => setSelectedProduct(null)}>
          <section className="lx-service-panel lx-product-panel" role="dialog" aria-modal="true" aria-labelledby="lx-product-title" onClick={event => event.stopPropagation()}>
            <button className="lx-panel-close" type="button" onClick={() => setSelectedProduct(null)} aria-label="Close product details"><X size={20}/></button>
            <span className="lx-panel-eyebrow">FEATURED PRODUCT</span><h2 id="lx-product-title">{selectedProduct.name}</h2><p>{selectedProduct.description}</p>
            <div className="lx-product-price">{money(selectedProduct.price)}{selectedProduct.oldPrice ? <del>{money(selectedProduct.oldPrice)}</del> : null}</div>
            {selectedProduct.availableStock === undefined || Number(selectedProduct.availableStock) < 1 ? <span className="product-out-of-stock">Out of stock</span> : <button className="lx-panel-primary" onClick={() => { addToCart(selectedProduct.id); setSelectedProduct(null); setCartOpen(true); }}>Add to cart <ShoppingBag size={16}/></button>}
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
                  {authMode === 'signup' && <input required autoComplete="name" value={authName} onChange={event => setAuthName(event.target.value)} placeholder="Full name" style={{ padding: 13, border: '1px solid #d8e0e9', borderRadius: 10 }} />}
                  <input required type="email" autoComplete="email" value={authEmail} onChange={event => setAuthEmail(event.target.value)} placeholder="Email address" style={{ padding: 13, border: '1px solid #d8e0e9', borderRadius: 10 }} />
                  <div className="lx-password-field"><input required type={showAuthPassword ? 'text' : 'password'} {...(authMode === 'signup' ? { minLength: 8 } : {})} autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'} value={authPassword} onChange={event => setAuthPassword(event.target.value)} placeholder={authMode === 'signin' ? "Password" : "Password (at least 8 characters)"} /><button type="button" aria-label={showAuthPassword ? 'Hide password' : 'Show password'} onClick={() => setShowAuthPassword(value => !value)}>{showAuthPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
                  {authMode === 'signin' && <button type="button" onClick={() => setRecoveryMode('request')} style={{ justifySelf: 'end', border: 0, background: 'none', color: '#a77b32', fontWeight: 700, cursor: 'pointer' }}>Forgot password?</button>}
                  <button disabled={authBusy} type="submit" style={{ padding: 14, border: 0, borderRadius: 10, background: '#102746', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{authBusy ? 'Please wait…' : authMode === 'signin' ? 'Sign in securely' : 'Create account'}</button>
                </form>
                <p style={{ textAlign: 'center', color: '#68778b', fontSize: 13, margin: '18px 0 0' }}>
                  {authMode === 'signin' ? 'New to LogifyX?' : 'Already have an account?'}{' '}
                  <button type="button" onClick={() => setAuthMode(authMode === 'signin' ? 'signup' : 'signin')} style={{ border: 0, background: 'none', color: '#a77b32', fontWeight: 700, cursor: 'pointer' }}>{authMode === 'signin' ? 'Create account' : 'Sign in'}</button>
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
      {accountOpen && accountUser && <AccountDashboard user={accountUser} initialTab={supportTab ? 'support' : walletTab ? 'wallet' : accountUser?.email?.trim().toLowerCase() === 'deprinxc21@gmail.com' ? 'storefront' : 'dashboard'} onOpenService={(title) => { const service = quickLinks.find(item => item.title === title); if (service) setActiveQuickLink(service); }} onClose={() => { setAccountOpen(false); setWalletTab(false); setSupportTab(false); }} />}
      {notice && (
        <div className="toast">
          <Check size={16} /> {notice}
        </div>
      )}
      {cartOpen && (
        <div className="drawer-backdrop" onClick={() => setCartOpen(false)}>
          <aside className="cart-drawer" onClick={e => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <span>YOUR SELECTION</span>
                <h2>
                  Shopping bag <i>({cartCount})</i>
                </h2>
              </div>
              <button aria-label="Close bag" onClick={() => setCartOpen(false)}>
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
                {accountUser ? (
                  <>
                    <h3>You're successfully signed in{accountUser.name ? `, ${accountUser.name}` : ''}.</h3>
                    <p>Your LogifyX account is active. Your shopping bag is currently empty.</p>
                    <span className="cart-signed-in" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 20, background: "#eaf7ef", color: "#187344", fontSize: 11, fontWeight: 800 }}><Check size={14} /> Signed in{accountUser.email ? ` as ${accountUser.email}` : ''}</span>
                  </>
                ) : (
                  <>
                    <h3>Your bag is waiting.</h3>
                    <p>Add something useful to get started.</p>
                  </>                )}
                <button
                  className="button button-gold"
                  onClick={() => {
                    setCartOpen(false);
                    document
                      .getElementById('shop')
                      ?.scrollIntoView({ behavior: 'smooth' });                  }}
                >
                  Explore products
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export default App;