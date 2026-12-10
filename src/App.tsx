import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { getCurrentUser, signIn, signUp } from './appwrite';
import AccountDashboard from './AccountDashboard';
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
  Zap,
  UserRound,
  Wallet,
} from 'lucide-react';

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

function App() {
  const [products, setProducts] = useState<Product[]>(defaultProducts);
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
  const [accountOpen, setAccountOpen] = useState(false);
  const [walletTab, setWalletTab] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    getCurrentUser().then(setAccountUser).catch(() => setAccountUser(null));
    api.get('/api/products').then(({ data }) => {
      if (Array.isArray(data.products)) setProducts(data.products.map((item: Record<string, unknown>) => {
        const base = defaultProducts.find(product => product.id === Number(item.id)) ?? defaultProducts[0];
        return { ...base, ...item, id: Number(item.id), price: Number(item.price), oldPrice: Number(item.oldPrice) || undefined, icon: base.icon } as Product;
      }));
    }).catch(() => setProducts(defaultProducts));
  }, []);

  const openAccount = async () => {
    if (accountUser) { setAccountOpen(true); return; }
    setAuthMode('signin');
    setAuthOpen(true);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const walletReference = params.get('wallet_reference');
    const reference = params.get('reference');
    if (walletReference) {
      api.post('/api/wallet/topup/verify', { reference: walletReference })
        .then(({ data }) => setNotice(data.verified ? 'Wallet funded successfully. Your balance has been updated.' : 'Wallet funding is not confirmed yet.'))
        .catch(() => setNotice('Wallet funding verification is pending. Please refresh your wallet shortly.'))
        .finally(() => window.history.replaceState({}, '', window.location.pathname + window.location.hash));
      return;
    }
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

  const payWithWallet = async () => {
    if (!accountUser) {
      setWalletTab(true);
      setNotice('Please sign in to use your LogifyX wallet.');
      await openAccount();
      return;
    }
    setCheckoutBusy(true);
    try {
      const { data } = await api.post('/api/wallet/purchase', {
        items: cartItems.map(product => ({ id: product.id, quantity: cart[product.id] })),
      });
      setCart({});
      setCartOpen(false);
      setNotice(data.fulfillmentStatus === 'delivered' ? 'Wallet payment successful. Your order is ready in My products.' : 'Wallet payment successful. Your order is being prepared.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Wallet payment could not be completed.');
    } finally {
      setCheckoutBusy(false);
    }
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
      p =>
        (category === 'All products' || p.category === category) &&
        (p.name.toLowerCase().includes(query.toLowerCase()) ||
          p.description.toLowerCase().includes(query.toLowerCase()))
    );
    if (sort === 'low') list = [...list].sort((a, b) => a.price - b.price);
    if (sort === 'high') list = [...list].sort((a, b) => b.price - a.price);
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
      <div className="announcement">
        <span>
          <Sparkles size={13} /> THE LOGIFYX EDIT
        </span>
        <i /> Curated digital essentials. Delivered with ease.
      </div>
      <header className="header">
        <a className="brand" href="#home" aria-label="LogifyX home">
          <span className="brand-mark">
            L<span>.</span>
          </span>
          <span className="brand-word">
            LOGIFY<span>X</span>
            <small>DIGITAL MARKETPLACE</small>
          </span>
        </a>
        <nav className={mobileOpen ? 'nav nav-open' : 'nav'}>
          <a href="#home" onClick={() => setMobileOpen(false)}>
            Home
          </a>
          <a href="#shop" onClick={() => setMobileOpen(false)}>
            Marketplace
          </a>
          <a href="#benefits" onClick={() => setMobileOpen(false)}>
            Why LogifyX
          </a>
          <a href="#footer" onClick={() => setMobileOpen(false)}>
            Contact
          </a>
        </nav>
        <div className="header-actions">
          <button
            className="icon-button search-toggle"
            aria-label="Focus search"
            onClick={() => document.getElementById('product-search')?.focus()}
          >
            <Search size={19} />
          </button>
          <button className="account-button" onClick={() => { setWalletTab(true); void openAccount(); }}><Wallet size={16} /> Wallet</button>
          <button className="account-button" onClick={() => { setWalletTab(false); void openAccount(); }}><UserRound size={16} /> {accountUser ? 'My account' : 'Sign in'}</button>
          <button className="bag-button" onClick={() => setCartOpen(true)}>
            <ShoppingBag size={17} />
            <span>Bag</span>
            <b>{cartCount}</b>
          </button>
          <button
            className="mobile-menu"
            aria-label="Toggle menu"
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            {mobileOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      <main>
        <section className="storefront-overview" id="home">
          <div className="storefront-welcome">
            <div>
              <div className="storefront-kicker">LOGIFYX MARKETPLACE</div>
              <h1>Your Trusted Digital<br /><em>Marketplace.</em></h1>
              <p>Discover trusted digital products and services, enjoy a smooth checkout, and manage every order from one secure account.</p>
            </div>
            <div className="storefront-support-card">
              <span><Headphones size={17} /> CUSTOMER SUPPORT</span>
              <strong>Need help choosing?</strong>
              <small>Our support team can help with product questions and order updates.</small>
              <button onClick={() => { setWalletTab(false); void openAccount(); }}>Contact support <ArrowRight size={15} /></button>
            </div>
          </div>
          <div className="storefront-featured">
            <div>
              <span className="storefront-label">THE LOGIFYX EXPERIENCE</span>
              <h2>Everything digital. Made simple.</h2>
              <p>Explore useful digital subscriptions and services, with transparent Naira pricing and helpful support whenever you need it.</p>
            </div>
            <button onClick={() => { setCategory('Telegram Premium'); document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' }); }}>Explore the marketplace <ArrowRight size={16} /></button>
          </div>
          <div className="storefront-quick-heading">
            <h2>Shop by category</h2>
            <span>DISCOVER MORE</span>
          </div>
          <div className="storefront-quick-grid">
            <button onClick={() => { setCategory('Telegram Premium'); document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' }); }}>
              <span className="quick-icon"><Sparkles size={20} /></span>
              <b>Telegram Premium</b>
              <small>Gift plans · 3, 6 and 12 months</small>
              <em>View plans <ArrowRight size={14} /></em>
            </button>
            <button onClick={() => { setCategory('Creative tools'); document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' }); }}>
              <span className="quick-icon"><Monitor size={20} /></span>
              <b>Creative tools</b>
              <small>Design and video subscriptions</small>
              <em>Browse services <ArrowRight size={14} /></em>
            </button>
            <button onClick={() => { setCategory('Streaming'); document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' }); }}>
              <span className="quick-icon"><Headphones size={20} /></span>
              <b>Streaming services</b>
              <small>Entertainment subscription plans</small>
              <em>Browse services <ArrowRight size={14} /></em>
            </button>
            <button onClick={() => { setCategory('Productivity'); document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' }); }}>
              <span className="quick-icon"><Code2 size={20} /></span>
              <b>Productivity</b>
              <small>Tools for work and everyday tasks</small>
              <em>Browse services <ArrowRight size={14} /></em>
            </button>
          </div>
          <div className="storefront-fast-actions">
            <span>FAST ACTIONS</span>
            <button onClick={() => { setCategory('All products'); document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' }); }}>Browse all products</button>
            <button onClick={() => { setWalletTab(true); void openAccount(); }}><Wallet size={15} /> Fund wallet</button>
          </div>
          <p className="storefront-sample-note">Sample catalogue and prices — confirm availability and update your rates before accepting customer orders.</p>
        </section>
        <section className="hero" id="legacy-home">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-content">
            <div className="eyebrow">
              <span /> YOUR NEXT DIGITAL ADVANTAGE
            </div>
            <h1>
              Make room for
              <br />
              <em>better ideas.</em>
            </h1>
            <p className="hero-copy">
              Discover thoughtfully selected digital products, tools and
              resources that help you work smarter and create with confidence.
            </p>
            <div className="hero-actions">
              <a className="button button-gold" href="#shop">
                Explore marketplace <ArrowRight size={17} />
              </a>
              <a className="text-link" href="#benefits">
                Discover LogifyX <ChevronRight size={16} />
              </a>
            </div>
            <div className="hero-proof">
              <div className="proof-avatars">
                <span>L</span>
                <span>✦</span>
                <span>✓</span>
              </div>
              <div>
                <strong>A smarter way to shop digital</strong>
                <small>Curated essentials for modern creators</small>
              </div>
            </div>
          </div>
          <div
            className="hero-art"
            aria-label="Abstract premium digital product display"
          >
            <div className="art-glow" />
            <div className="art-card back-card">
              <div className="mini-label">THE CREATOR EDITION</div>
              <div className="back-lines" />
              <div className="back-stamp">LX</div>
            </div>
            <div className="art-card main-card">
              <div className="card-top">
                <span className="tiny-brand">LOGIFYX / 001</span>
                <span className="card-dot" />
              </div>
              <div className="card-emblem">
                L<span>.</span>
              </div>
              <div className="card-title">
                Digital
                <br />
                <i>essentials.</i>
              </div>
              <div className="card-bottom">
                <span>CURATED FOR YOU</span>
                <span>2026 — LX</span>
              </div>
            </div>
            <div className="floating-chip chip-top">
              <span className="chip-check">
                <Check size={13} />
              </span>
              <div>
                <b>Instant access</b>
                <small>Digital convenience</small>
              </div>
            </div>
            <div className="floating-chip chip-bottom">
              <Star size={15} fill="currentColor" />
              <div>
                <b>Curated quality</b>
                <small>Worth your time</small>
              </div>
            </div>
          </div>
          <div className="hero-foot">
            <span>01 / DISCOVER</span>
            <span>SCROLL TO EXPLORE ↓</span>
          </div>
        </section>

        <section className="trust-strip" id="benefits">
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
                Popular digital essentials
              </h2>
              <p>
                Explore our current selection of digital subscriptions and services.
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
                  <select
                    value={sort}
                    onChange={e => setSort(e.target.value)}
                    aria-label="Sort products"
                  >
                    <option value="featured">Featured</option>
                    <option value="low">Price: low to high</option>
                    <option value="high">Price: high to low</option>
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
                <span><b>{filtered.reduce((total, product) => total + (Number(product.availableStock) || 0), 0).toLocaleString('en-NG')}</b> AVAILABLE UNITS</span>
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
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, margin: '12px 0 4px', fontSize: 12, fontWeight: 800, letterSpacing: 0.4, color: product.availableStock === undefined ? '#777' : Number(product.availableStock) > 0 ? '#18794e' : '#c62828' }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: product.availableStock === undefined ? '#999' : Number(product.availableStock) > 0 ? '#20a36b' : '#c62828', display: 'inline-block' }} />
                            {product.availableStock === undefined ? 'CHECKING STOCK…' : product.availableStock > 0 ? `${product.availableStock} AVAILABLE` : 'OUT OF STOCK'}
                          </div>
                          <div className="product-bottom">
                            <div>
                              <strong>{money(product.price)}</strong>
                              {product.oldPrice && (
                                <del>{money(product.oldPrice)}</del>
                              )}
                            </div>
                            <button
                              aria-label={'Add ' + product.name + ' to bag'}
                              disabled={product.availableStock !== undefined && Number(product.availableStock) < 1}
                              title={product.availableStock !== undefined && Number(product.availableStock) < 1 ? 'Out of stock' : 'Add to bag'}
                              onClick={() => addToCart(product.id)}
                              style={product.availableStock !== undefined && Number(product.availableStock) < 1 ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
                            >
                              <Plus size={18} />
                            </button>
                          </div>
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

        <section className="closing-banner">
          <div className="closing-mark">
            L<span>.</span>
          </div>
          <div>
            <div className="eyebrow">
              <span /> YOUR IDEAS, WELL EQUIPPED
            </div>
            <h2>
              Good tools. Better <em>possibilities.</em>
            </h2>
            <p>
              Make your next move with digital resources that work as hard as
              you do.
            </p>
          </div>
          <a href="#shop" className="button button-outline">
            Explore the collection <ArrowRight size={17} />
          </a>
        </section>
      </main>

      <footer id="footer">
        <a className="brand footer-brand" href="#home">
          <span className="brand-mark">
            L<span>.</span>
          </span>
          <span className="brand-word">
            LOGIFY<span>X</span>
            <small>DIGITAL MARKETPLACE</small>
          </span>
        </a>
        <p>Subscriptions, services and digital essentials in one marketplace.</p>
        <div className="footer-bottom">
          <span>© 2026 LOGIFYX. ALL RIGHTS RESERVED.</span>
          <span>
            MADE FOR WHAT'S NEXT <b>✳</b>
          </span>
        </div>
      </footer>

      {authOpen && (
        <div className="drawer-backdrop" role="presentation" onClick={() => setAuthOpen(false)} style={{ zIndex: 1200 }}>
          <section role="dialog" aria-modal="true" aria-labelledby="lx-auth-title" onClick={event => event.stopPropagation()} style={{ width: 'min(440px, calc(100% - 32px))', margin: 'auto', padding: 28, borderRadius: 20, background: '#fff', boxShadow: '0 24px 80px rgba(5,18,38,.28)' }}>
            <button type="button" onClick={() => setAuthOpen(false)} aria-label="Close sign in" style={{ float: 'right', border: 0, background: 'transparent', fontSize: 24, cursor: 'pointer' }}>×</button>
            <span style={{ color: '#b58b43', fontSize: 11, letterSpacing: '.16em', fontWeight: 800 }}>LOGIFYX ACCOUNT</span>
            <h2 id="lx-auth-title" style={{ color: '#102746', margin: '8px 0' }}>{authMode === 'signin' ? 'Welcome back' : 'Create your account'}</h2>
            <p style={{ color: '#68778b', margin: '0 0 22px', fontSize: 14 }}>Sign in to manage orders, wallet and digital purchases.</p>
            <form onSubmit={submitAuth} style={{ display: 'grid', gap: 12 }}>
              {authMode === 'signup' && <input required autoComplete="name" value={authName} onChange={event => setAuthName(event.target.value)} placeholder="Full name" style={{ padding: 13, border: '1px solid #d8e0e9', borderRadius: 10 }} />}
              <input required type="email" autoComplete="email" value={authEmail} onChange={event => setAuthEmail(event.target.value)} placeholder="Email address" style={{ padding: 13, border: '1px solid #d8e0e9', borderRadius: 10 }} />
              <input required type="password" minLength={8} autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'} value={authPassword} onChange={event => setAuthPassword(event.target.value)} placeholder="Password (at least 8 characters)" style={{ padding: 13, border: '1px solid #d8e0e9', borderRadius: 10 }} />
              <button disabled={authBusy} type="submit" style={{ padding: 14, border: 0, borderRadius: 10, background: '#102746', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{authBusy ? 'Please wait…' : authMode === 'signin' ? 'Sign in securely' : 'Create account'}</button>
            </form>
            <p style={{ textAlign: 'center', color: '#68778b', fontSize: 13, margin: '18px 0 0' }}>
              {authMode === 'signin' ? 'New to LogifyX?' : 'Already have an account?'}{' '}
              <button type="button" onClick={() => setAuthMode(authMode === 'signin' ? 'signup' : 'signin')} style={{ border: 0, background: 'none', color: '#a77b32', fontWeight: 700, cursor: 'pointer' }}>{authMode === 'signin' ? 'Create account' : 'Sign in'}</button>
            </p>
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
      {accountOpen && accountUser && <AccountDashboard user={accountUser} initialTab={walletTab ? 'wallet' : 'orders'} onClose={() => { setAccountOpen(false); setWalletTab(false); }} />}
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
                    onClick={payWithWallet}
                    disabled={checkoutBusy || !cartItems.length}
                    style={{ marginBottom: 9, background: '#102746' }}
                  >
                    {checkoutBusy ? 'Processing wallet payment…' : 'Pay with LogifyX wallet'} <Wallet size={16} />
                  </button>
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
                <ShoppingBag size={34} />
                <h3>Your bag is waiting.</h3>
                <p>Add something useful to get started.</p>
                <button
                  className="button button-gold"
                  onClick={() => {
                    setCartOpen(false);
                    document
                      .getElementById('shop')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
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
