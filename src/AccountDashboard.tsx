import { useEffect, useMemo, useRef, useState } from 'react';
import { api, auth } from '@appdeploy/client';
import { ArrowLeft, Boxes, Check, Clipboard, Copy, KeyRound, Package, Plus, RefreshCw, ShieldCheck, ShoppingBag, Upload, Wallet, Bot, BarChart3, Send } from 'lucide-react';

type AccountUser = { userId: string; email?: string; name?: string; role?: string };
type DeliveredAccount = { productId: number; productName: string; account: string; password: string; notes: string };
type DeliveredFile = { productId: number; productName: string; fileName: string };
type Order = { id: string; email: string; amount: number; currency: string; items: Array<{ id: number; name: string; quantity: number }>; status: string; fulfillmentStatus: string; deliveredAccounts: DeliveredAccount[]; deliveredFiles: DeliveredFile[]; createdAt: string };
type Inventory = { id: string; productId: number; account: string; notes: string; status: string; createdAt: string };
type ProductMeta = { id: number; name: string; category?: string; description?: string };
type SupportTicket = { id: string; customerEmail: string; status: string; messages: Array<{ sender: string; body: string; createdAt: string }>; createdAt: string; updatedAt: string };
const catalog = [
  { id: 1, name: 'Telegram Premium Gift — 3 Months' },
  { id: 2, name: 'Telegram Premium Gift — 6 Months' },
  { id: 3, name: 'Telegram Premium Gift — 12 Months' },
  { id: 4, name: 'Canva Pro — 30-Day Subscription' },
  { id: 5, name: 'CapCut Pro — 30-Day Subscription' },
  { id: 6, name: 'Spotify Premium — 30-Day Plan' },
  { id: 7, name: 'YouTube Premium — 30-Day Plan' },
  { id: 8, name: 'Microsoft 365 Personal — 30 Days' },
];
const naira = (kobo: number) => '₦' + Math.round(kobo / 100).toLocaleString('en-NG');
const styles = {
  shell: { position: 'fixed' as const, inset: 0, zIndex: 80, overflowY: 'auto' as const, background: '#f1f4f8', color: '#26344a', fontFamily: 'DM Sans, sans-serif' },
  top: { minHeight: 76, padding: '16px clamp(18px,5vw,64px)', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid #dfe5ec' },
  card: { background: '#fff', borderRadius: 18, padding: '22px', boxShadow: '0 10px 30px rgba(20,35,55,.06)', marginBottom: 18 },
  button: { border: 0, borderRadius: 9, padding: '12px 16px', background: '#102746', color: '#fff', fontWeight: 700, cursor: 'pointer' as const },
  input: { width: '100%', padding: 12, border: '1px solid #d8e0e9', borderRadius: 8, marginTop: 7, color: '#17263d', background: '#fff' },
};
export default function AccountDashboard({ user, onClose, initialTab = 'orders' }: { user: AccountUser; onClose: () => void; initialTab?: 'orders' | 'wallet' }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [productCatalog, setProductCatalog] = useState<ProductMeta[]>([]);
  const [walletBalance, setWalletBalance] = useState(0);
  const [walletTransactions, setWalletTransactions] = useState<Array<{ id: string; type: string; amountKobo: number; description: string; status: string; createdAt: string }>>([]);
  const [topupAmount, setTopupAmount] = useState('1000');
  const [walletBusy, setWalletBusy] = useState(false);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [tab, setTab] = useState<'orders' | 'products' | 'admin' | 'assistant' | 'sales' | 'storefront' | 'marketing' | 'support' | 'supportInbox' | 'wallet'>(initialTab);
  const [admin, setAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [productId, setProductId] = useState('1');
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [notes, setNotes] = useState('');
  const [csv, setCsv] = useState('');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [salesInsights, setSalesInsights] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [copyDetails, setCopyDetails] = useState('');
  const [copyTone, setCopyTone] = useState('Professional and persuasive');
  const [generatedCopy, setGeneratedCopy] = useState('');
  const [marketingProductId, setMarketingProductId] = useState('1');
  const [marketingChannel, setMarketingChannel] = useState('Facebook');
  const [marketingGoal, setMarketingGoal] = useState('Product awareness');
  const [marketingTone, setMarketingTone] = useState('Engaging and professional');
  const [marketingOffer, setMarketingOffer] = useState('');
  const [marketingCopy, setMarketingCopy] = useState('');
  const [supportQuestion, setSupportQuestion] = useState('');
  const [supportAnswer, setSupportAnswer] = useState('');
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [adminSupportTickets, setAdminSupportTickets] = useState<SupportTicket[]>([]);
  const [supportDraft, setSupportDraft] = useState('');
  const [adminReply, setAdminReply] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const [fileBusy, setFileBusy] = useState(false);
  const [digitalFilePath, setDigitalFilePath] = useState('');
  const [digitalFileName, setDigitalFileName] = useState('');
  const [managedProducts, setManagedProducts] = useState<Array<{ id: number; name: string; category: string; price: number; description: string; imageUrl: string; oldPrice?: number; badge?: string; tag?: string; published: boolean; featured: boolean }>>([]);
  const [editProduct, setEditProduct] = useState({ id: '9', name: '', category: 'Business', price: '', description: '', imageUrl: '', oldPrice: '', badge: '', tag: 'DIGITAL PRODUCT', published: true, featured: false });
  const fileRef = useRef<HTMLInputElement>(null);
  const inventoryCatalog = [...catalog, ...managedProducts.filter(product => !catalog.some(item => item.id === product.id)).map(product => ({ id: product.id, name: product.name }))];

  const load = async () => {
    setBusy(true);
    try {
      const [accountResponse] = await Promise.all([api.get('/api/account')]);
      setOrders(accountResponse.data.orders ?? []);
      try { const support = await api.get('/api/support/tickets'); setSupportTickets(support.data.tickets ?? []); } catch { setSupportTickets([]); }
      try {
        const catalogueResponse = await api.get('/api/products');
        setProductCatalog(catalogueResponse.data.products ?? []);
      } catch { setProductCatalog([]); }
      try {
        const walletResponse = await api.get('/api/wallet');
        setWalletBalance(Number(walletResponse.data.balanceKobo) || 0);
        setWalletTransactions(walletResponse.data.transactions ?? []);
      } catch { setMessage('Wallet details could not be loaded. Please refresh.'); }
      try {
        const adminResponse = await api.get('/api/admin/access');
        const allowed = Boolean(adminResponse.data.allowed);
        setAdmin(allowed);
        if (allowed) {
          const productsResponse = await api.get('/api/admin/products');
          setManagedProducts(productsResponse.data.products ?? []);
          try { const support = await api.get('/api/admin/support/tickets'); setAdminSupportTickets(support.data.tickets ?? []); } catch { setAdminSupportTickets([]); }
          try {
            const stock = await api.get('/api/admin/inventory');
            setInventory(stock.data.items ?? []);
          } catch {
            setInventory([]);
            setMessage('Admin access is active, but inventory could not be loaded. Please check owner permissions and refresh.');
          }
        }
      } catch { setAdmin(false); }
    } catch {
      setMessage('We could not load your account. Please refresh and try again.');
    } finally { setBusy(false); }
  };
  useEffect(() => { void load(); }, []);

  const startWalletTopup = async () => {
    const amount = Number(topupAmount);
    if (!Number.isSafeInteger(amount) || amount < 100 || amount > 5000000) {
      setMessage('Enter an amount between ₦100 and ₦5,000,000.');
      return;
    }
    setWalletBusy(true);
    try {
      const result = await api.post('/api/wallet/topup/initialize', { amount });
      if (!result.data.authorizationUrl) throw new Error('Paystack funding link was not returned.');
      window.location.assign(result.data.authorizationUrl);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Wallet funding could not be started.');
      setWalletBusy(false);
    }
  };
  const delivered = useMemo(() => orders.flatMap(order => order.deliveredAccounts.map(item => ({ ...item, orderId: order.id }))), [orders]);
  const productDetails = (id: number) => productCatalog.find(product => product.id === id);
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setMessage('Copied to clipboard.'); }
    catch { setMessage('Copy is unavailable in this browser. Select and copy the text instead.'); }
  };
  const saveManual = async () => {
    if (!account.trim() || !password.trim()) { setMessage('Enter both the account/login and password.'); return; }
    setBusy(true);
    try {
      await api.post('/api/admin/inventory', { items: [{ productId: Number(productId), account, password, notes }] });
      setAccount(''); setPassword(''); setNotes(''); setMessage('Account added to available stock.'); await load();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save inventory.'); }
    finally { setBusy(false); }
  };
  const importCsv = async () => {
    const rows = csv.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const dataRows = rows[0]?.toLowerCase().includes('productid') ? rows.slice(1) : rows;
    const items = dataRows.map(line => {
      const [pid, login, pass, ...rest] = line.split(',');
      return { productId: Number(pid), account: login?.trim(), password: pass?.trim(), notes: rest.join(',').trim() };
    });
    if (!items.length || items.length > 100) { setMessage('CSV upload must contain 1–100 account rows.'); return; }
    setBusy(true);
    try {
      const result = await api.post('/api/admin/inventory', { items });
      setCsv(''); setMessage(result.data.added + ' accounts imported successfully.'); await load();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'CSV import failed.'); }
    finally { setBusy(false); }
  };
  const askProductAssistant = async () => {
    if (aiQuestion.trim().length < 3) { setMessage('Please enter a product question first.'); return; }
    setAiBusy(true); setAiAnswer('');
    try { const result = await api.post('/api/ai/product-help', { question: aiQuestion.trim() }); setAiAnswer(result.data.answer ?? 'I could not prepare an answer. Please try again.'); }
    catch (e) { setAiAnswer(e instanceof Error ? e.message : 'The assistant is temporarily unavailable.'); }
    finally { setAiBusy(false); }
  };
  const generateMarketingCopy = async () => {
    setAiBusy(true); setMarketingCopy('');
    try { const result = await api.post('/api/admin/ai/marketing', { productId: Number(marketingProductId), channel: marketingChannel, goal: marketingGoal, tone: marketingTone, offer: marketingOffer }); setMarketingCopy(result.data.copy ?? 'No copy returned.'); }
    catch (e) { setMarketingCopy(e instanceof Error ? e.message : 'Marketing assistant unavailable.'); }
    finally { setAiBusy(false); }
  };
  const askCustomerSupport = async () => {
    if (supportQuestion.trim().length < 3) { setMessage('Enter your support question first.'); return; }
    setAiBusy(true); setSupportAnswer('');
    try { const result = await api.post('/api/account/ai-support', { question: supportQuestion.trim() }); setSupportAnswer(result.data.answer ?? 'No answer returned.'); }
    catch (e) { setSupportAnswer(e instanceof Error ? e.message : 'Customer support unavailable.'); }
    finally { setAiBusy(false); }
  };
  const sendHumanSupportMessage = async () => {
    if (supportDraft.trim().length < 3) { setMessage('Write a message of at least 3 characters.'); return; }
    setBusy(true);
    try { await api.post('/api/support/tickets', { message: supportDraft.trim() }); setSupportDraft(''); const result = await api.get('/api/support/tickets'); setSupportTickets(result.data.tickets ?? []); setMessage('Your message has been sent to the LogifyX support team.'); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Your support message could not be sent.'); }
    finally { setBusy(false); }
  };
  const replyToSupportTicket = async (ticketId: string) => {
    if (adminReply.trim().length < 2) { setMessage('Write a reply before sending.'); return; }
    setBusy(true);
    try { await api.post('/api/admin/support/tickets/' + encodeURIComponent(ticketId) + '/reply', { message: adminReply.trim() }); setAdminReply(''); const result = await api.get('/api/admin/support/tickets'); setAdminSupportTickets(result.data.tickets ?? []); setMessage('Your reply has been sent to the customer.'); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'The reply could not be sent.'); }
    finally { setBusy(false); }
  };
  const generateProductCopy = async () => {
    if (!editProduct.name.trim() || !editProduct.category.trim()) { setMessage('Enter the product name and category before generating copy.'); return; }
    setAiBusy(true); setGeneratedCopy('');
    try {
      const result = await api.post('/api/admin/ai/product-description', { name: editProduct.name, category: editProduct.category, price: Number(editProduct.price) || 0, details: copyDetails, tone: copyTone });
      setGeneratedCopy(result.data.description ?? 'No description was returned.');
    } catch (e) { setGeneratedCopy(e instanceof Error ? e.message : 'The AI copywriter is temporarily unavailable.'); }
    finally { setAiBusy(false); }