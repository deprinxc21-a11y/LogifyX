import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import { signOut, account as appwriteAccount, client } from './appwrite';
import { Storage, ID, Permission, Role } from 'appwrite';
import { ArrowLeft, Bell, Inbox, Boxes, Check, Clipboard, Copy, KeyRound, Package, Plus, RefreshCw, ShieldCheck, ShoppingBag, Upload, Wallet, Bot, BarChart3, Send, Home, Headphones, Eye, EyeOff, Globe, Smartphone, Star, Phone, ChartNoAxesCombined, History, LockKeyhole, Menu, Search, UserRound } from 'lucide-react';
import './customer-dashboard-polish.css';
import StorefrontManagementCentre from './StorefrontManagementCentre';
import SiteEditor from './SiteEditor';

type HomepageBanner = { id:string; title:string; description:string; imageUrl:string; alt:string; buttonText:string; destinationUrl:string; active:boolean; order:number };
type AccountUser = { userId: string; email?: string; name?: string; role?: string };
type DeliveredAccount = { productId: number; productName: string; account: string; password: string; notes: string };
type DeliveredFile = { itemId?: string; productId: number; productName: string; fileName: string };
type Order = { id: string; email: string; amount: number; currency: string; items: Array<{ id: number; name: string; quantity: number; unitPrice?: number }>; status: string; fulfillmentStatus: string; deliveredAccounts: DeliveredAccount[]; deliveredFiles: DeliveredFile[]; createdAt: string; paymentMethod?: string; paymentStatus?: string; transferReference?: string; refundRequest?: { status?: string; requestedAt?: string; reason?: string } };
type Inventory = { id: string; productId: number; account: string; notes: string; status: string; createdAt: string; orderId?: string; customerEmail?: string };
type ProductMeta = { id: number; name: string; category?: string; description?: string };
type WalletTopupRequest = { id: string; userId: string; email?: string; amountKobo: number; transferReference?: string; status: string; createdAt: string; paymentMethod?: string };
type SupportTicket = { id: string; customerEmail: string; status: string; messages: Array<{ sender: string; body: string; createdAt: string }>; createdAt: string; lastMessageAt?: string };
type CustomerEsimOrder = { id:string; status:string; supplierOrderStatus?:string; amountKobo:number; currency:'NGN'; createdAt:string|null; updatedAt:string|null; planName?:string; destination?:string; data?:string; validity?:string; delivery?:Record<string,unknown>; deliveryUnavailable?:boolean };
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
  shell: { position: 'fixed' as const, inset: 0, zIndex: 80, overflowY: 'auto' as const, background: '#F8F9FA', color: '#333333', fontFamily: 'DM Sans, sans-serif' },
  top: { minHeight: 76, padding: '16px clamp(18px,5vw,64px)', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid #E8EAF0' },
  card: { background: '#fff', borderRadius: 18, padding: '22px', boxShadow: '0 10px 30px rgba(20,35,55,.06)', marginBottom: 18 },
  button: { border: 0, borderRadius: 9, padding: '12px 16px', background: '#0A1931', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' as const },
  input: { width: '100%', padding: 12, border: '1px solid #E8EAF0', borderRadius: 8, marginTop: 7, color: '#17263d', background: '#fff' },
};
export default function AccountDashboard({ user, onClose, initialTab = 'dashboard', onOpenService, initialSupportMessage = '' }: { user: AccountUser; onClose: () => void; initialTab?: 'dashboard' | 'orders' | 'wallet' | 'support'; onOpenService?: (title: string) => void; initialSupportMessage?: string }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [numberOrders, setNumberOrders] = useState<any[]>([]);
  const [selectedNumberOrder, setSelectedNumberOrder] = useState<any>(null);
  const [numberOrdersBusy, setNumberOrdersBusy] = useState(false);
  const [numberOrderMessages, setNumberOrderMessages] = useState<Record<string,string>>({});
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [esimOrders, setEsimOrders] = useState<CustomerEsimOrder[]>([]);
  const [esimOrdersBusy, setEsimOrdersBusy] = useState(false);
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [adminEsimPayments, setAdminEsimPayments] = useState<any[]>([]);
  const [esimSyncBusy, setEsimSyncBusy] = useState('');
  const [smsCountries, setSmsCountries] = useState<any[]>([]);
  const [smsServices, setSmsServices] = useState<any>(null);
  const [smsBalance, setSmsBalance] = useState<any>(null);
  const [smsCountry, setSmsCountry] = useState('');
  const [smsBusy, setSmsBusy] = useState(false);
  const [smsError, setSmsError] = useState('');
  const [surePlugDiagnostics, setSurePlugDiagnostics] = useState<Record<string,unknown> | null>(null);
  const [surePlugBusy, setSurePlugBusy] = useState(false);
  const [surePlugError, setSurePlugError] = useState('');
  const [surePlugBalance, setSurePlugBalance] = useState<any>(null);
  const [surePlugBalanceBusy, setSurePlugBalanceBusy] = useState(false);
  const [surePlugBalanceError, setSurePlugBalanceError] = useState('');
  const [smmCategories, setSmmCategories] = useState<any[]>([]);
  const [smmServices, setSmmServices] = useState<any[]>([]);
  const [smmCategory, setSmmCategory] = useState('');
  const [smmBusy, setSmmBusy] = useState(false);
  const [smmError, setSmmError] = useState('');
  const [xclusiveBalance, setXclusiveBalance] = useState<any>(null);
  const [esimTradeBalance, setEsimTradeBalance] = useState<any>(null);
  const [esimTradeBalanceBusy, setEsimTradeBalanceBusy] = useState(false);
  const [esimTradeBalanceError, setEsimTradeBalanceError] = useState('');
  const [providerWalletBusy, setProviderWalletBusy] = useState(false);
  const [providerWalletError, setProviderWalletError] = useState('');
  const [priceControls, setPriceControls] = useState<any[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<Record<string,string>>({});
  const [priceBusy, setPriceBusy] = useState(false);
  const [priceError, setPriceError] = useState('');
  const [numbersMarginDraft, setNumbersMarginDraft] = useState('');
  const [boostMarginDraft, setBoostMarginDraft] = useState('');
  const [rentalsMarginDraft, setRentalsMarginDraft] = useState('');
  const [logsMarginDraft, setLogsMarginDraft] = useState('35');
  const [esimPricing, setEsimPricing] = useState<any>(null);
  const [esimMarginDraft, setEsimMarginDraft] = useState('');
  const [esimRateOverrideDraft, setEsimRateOverrideDraft] = useState('');
  const [esimPricingBusy, setEsimPricingBusy] = useState(false);
  const [revenueOrders, setRevenueOrders] = useState<any[]>([]);
  const [revenueDate, setRevenueDate] = useState('all');
  const [revenueType, setRevenueType] = useState('all');
  const [revenueStatus, setRevenueStatus] = useState('all');
  const [financeData, setFinanceData] = useState<any>(null);
  const [financeBusy, setFinanceBusy] = useState(false);
  const [logsOrders, setLogsOrders] = useState<any[]>([]);
  const [logsOrdersBusy, setLogsOrdersBusy] = useState(false);
  const [logsReconciliation, setLogsReconciliation] = useState<any[]>([]);
  const [logsSupplierHistory, setLogsSupplierHistory] = useState<any[]>([]);
  const [logsReconciliationBusy, setLogsReconciliationBusy] = useState(false);
  const [logsReconciliationError, setLogsReconciliationError] = useState('');
  const [boostReconciliation, setBoostReconciliation] = useState<any[]>([]);
  const [boostSupplierHistory, setBoostSupplierHistory] = useState<any[]>([]);
  const [boostReconciliationBusy, setBoostReconciliationBusy] = useState(false);
  const [boostReconciliationError, setBoostReconciliationError] = useState('');
  const [providerOrders, setProviderOrders] = useState<{sms:any[];smm:any[]}>({sms:[],smm:[]});
  const [adminSmsQueue, setAdminSmsQueue] = useState<any[]>([]);
  const [adminSmsQueueBusy, setAdminSmsQueueBusy] = useState(false);
  const [adminSmsCancelBusy, setAdminSmsCancelBusy] = useState('');
  const [providerOrdersBusy, setProviderOrdersBusy] = useState(false);
  const [providerOrdersError, setProviderOrdersError] = useState('');
  const [surePlugOrders, setSurePlugOrders] = useState<any[]>([]);
  const [providerOrderDetail, setProviderOrderDetail] = useState<any>(null);
  const [providerOrderDetailBusy, setProviderOrderDetailBusy] = useState(false);
  const [providerOrderDetailError, setProviderOrderDetailError] = useState('');
  const [providerOrderActionBusy, setProviderOrderActionBusy] = useState(false);
  const [customerBoostOrders, setCustomerBoostOrders] = useState<any[]>([]);
  const [customerBoostActions, setCustomerBoostActions] = useState<Record<string,string>>({});
  const [customerBoostMessages, setCustomerBoostMessages] = useState<Record<string,string>>({});

  const [appwriteUsers, setAppwriteUsers] = useState<Array<{ id:string; email:string; name:string; status:boolean; registration:string|null; lastSignIn:string|null; walletBalanceKobo:number; depositsKobo:number; spentKobo:number; refundsKobo:number; reservedKobo:number; adjustmentCreditsKobo:number; adjustmentDebitsKobo:number; reconciliationDeltaKobo:number; reconciliationStatus:string }>>([]);
  const [selectedAdminUser, setSelectedAdminUser] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [productCatalog, setProductCatalog] = useState<ProductMeta[]>([]);
  const [walletBalance, setWalletBalance] = useState(0);
  const [bonusBalanceKobo, setBonusBalanceKobo] = useState(0);
  const [walletReservedKobo, setWalletReservedKobo] = useState(0);
  const [walletSpentThisMonthKobo, setWalletSpentThisMonthKobo] = useState(0);
  const [walletLifetimeDepositedKobo, setWalletLifetimeDepositedKobo] = useState(0);
  const [walletLifetimeSpentKobo, setWalletLifetimeSpentKobo] = useState(0);
  const [walletLifetimeRefundedKobo, setWalletLifetimeRefundedKobo] = useState(0);
  const [walletReconciliationDeltaKobo, setWalletReconciliationDeltaKobo] = useState(0);
  const [walletReconciliationStatus, setWalletReconciliationStatus] = useState('needs_review');
  const [walletTransactions, setWalletTransactions] = useState<any[]>([]);
  const [walletFilter, setWalletFilter] = useState<'all'|'topups'|'orders'|'refunds'>('all');
  const [walletSearch, setWalletSearch] = useState('');
  const [walletSelected, setWalletSelected] = useState<any>(null);
  const [topupAmount, setTopupAmount] = useState('1000');
  const [walletBusy, setWalletBusy] = useState(false);
  const [showBankTransfer, setShowBankTransfer] = useState(false);
  const [transferReference, setTransferReference] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoAdminCodes, setPromoAdminCodes] = useState<any[]>([]);
  const [promoAdminClaims, setPromoAdminClaims] = useState<any[]>([]);
  const [promoAdminReward, setPromoAdminReward] = useState('300');
  const [promoAdminMinimum, setPromoAdminMinimum] = useState('1000');
  const [promoAdminQuantity, setPromoAdminQuantity] = useState('10');
  const [promoAdminLimit, setPromoAdminLimit] = useState('');
  const [promoAdminExpiry, setPromoAdminExpiry] = useState('');
  const [promoAdminCustom, setPromoAdminCustom] = useState('');
  const [promoAdminBusy, setPromoAdminBusy] = useState(false);
  const [personalPromo, setPersonalPromo] = useState<any>(null);
  const [bankTopups, setBankTopups] = useState<WalletTopupRequest[]>([]);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [banners, setBanners] = useState<HomepageBanner[]>([]);
  const [catalogueAppearance, setCatalogueAppearance] = useState({"background":"white","cardSize":"compact","desktopColumns":3,"mobileColumns":2,"cardStyle":"rounded","imageSize":"medium","layout":"grid","showDescription":true,"showRatings":true,"showBadges":true,"buttonColor":"green"});
  const [catalogueAppearanceBusy, setCatalogueAppearanceBusy] = useState(false);
  const [bannerDraft, setBannerDraft] = useState<HomepageBanner>({ id:'', title:'', description:'', imageUrl:'', alt:'', buttonText:'Shop Now', destinationUrl:'https://www.logifyx.xyz/', active:true, order:0 });
  const [bannerImageBusy, setBannerImageBusy] = useState(false);
  const [bannerImageFile, setBannerImageFile] = useState<File | null>(null);
  const [bannerSaveBusy, setBannerSaveBusy] = useState(false);
  const [bannerImagePreview, setBannerImagePreview] = useState('');
  const [bannerUploadError, setBannerUploadError] = useState('');
  const [tab, setTab] = useState<'dashboard' | 'orders' | 'products' | 'admin' | 'assistant' | 'sales' | 'storefront' | 'marketing' | 'support' | 'supportInbox' | 'wallet' | 'payments' | 'esimPayments' | 'walletReviews' | 'users' | 'sms' | 'smm' | 'logs' | 'logsPrice' | 'revenue' | 'finance' | 'banners' | 'profile' | 'providerWallet' | 'emailCentre' | 'catalogueAppearance' | 'siteEditor' | 'promos'>(initialTab);
  const tabHistoryRef = useRef<typeof tab[]>([]);
  const navigateToTab = (nextTab: typeof tab) => {
    if (nextTab === tab) return;
    tabHistoryRef.current.push(tab);
    setTab(nextTab);
  };
  const goBackToPreviousTab = () => {
    const previousTab = tabHistoryRef.current.pop();
    setTab(previousTab || 'dashboard');
  };
  const [showBalance, setShowBalance] = useState(true);

  const [admin, setAdmin] = useState(false);
  const [profileName, setProfileName] = useState(user.name || '');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState('');
  const [profileAvatarFile, setProfileAvatarFile] = useState<File | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const profileFileRef = useRef<HTMLInputElement>(null);
  const profileStorage = useMemo(() => new Storage(client), []);
  useEffect(() => {
    if (admin) return;
    let active = true;
    void appwriteAccount.get().then(current => {
      if (!active) return;
      setProfileName(current.name || user.name || '');
      const fileId = (current.prefs as Record<string, unknown> | undefined)?.profileAvatarFileId;
      if (typeof fileId === 'string' && fileId) {
        try { setProfileAvatarUrl(profileStorage.getFileView({ bucketId: 'logifyx_customer_profiles', fileId }).toString()); } catch {}
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [admin, profileStorage, user.name]);
  const saveCustomerProfile = async () => {
    if (!profileName.trim()) { setMessage('Please enter your name.'); return; }
    setProfileBusy(true);
    try {
      const current = await appwriteAccount.get();
      let avatarFileId = (current.prefs as Record<string, unknown> | undefined)?.profileAvatarFileId;
      if (profileAvatarFile) {
        const uploaded = await profileStorage.createFile({
          bucketId: 'logifyx_customer_profiles',
          fileId: ID.unique(),
          file: profileAvatarFile,
          permissions: [Permission.read(Role.user(user.userId)), Permission.update(Role.user(user.userId)), Permission.delete(Role.user(user.userId))]
        });
        avatarFileId = uploaded.$id;
      }
      await appwriteAccount.updateName(profileName.trim());
      await appwriteAccount.updatePrefs({ ...(current.prefs || {}), ...(avatarFileId ? { profileAvatarFileId: avatarFileId } : {}) });
      if (typeof avatarFileId === 'string' && avatarFileId) setProfileAvatarUrl(profileStorage.getFileView({ bucketId: 'logifyx_customer_profiles', fileId: avatarFileId }).toString());
      setProfileAvatarFile(null);
      if (profileFileRef.current) profileFileRef.current.value = '';
      setMessage('Your profile has been updated successfully.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Your profile could not be saved. Please try again.');
    } finally { setProfileBusy(false); }
  };

  const [adminSidebarOpen, setAdminSidebarOpen] = useState(() => typeof window === 'undefined' || !window.matchMedia('(max-width: 768px)').matches);
  const isAdminEmail = ['deprinxz1@gmail.com', 'deprinxc21@gmail.com'].includes((user.email ?? '').trim().toLowerCase());
  const [adminAccessChecked, setAdminAccessChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [resendStatus, setResendStatus] = useState<any>(null);
  const [resendTestStatus, setResendTestStatus] = useState<any>(null);
  const [resendBusy, setResendBusy] = useState(false);
  const [emailTemplate, setEmailTemplate] = useState('welcome');
  const [emailRecipientSearch, setEmailRecipientSearch] = useState('');
  const [emailSelectedRecipients, setEmailSelectedRecipients] = useState<string[]>([]);
  const [emailOrderId, setEmailOrderId] = useState('');
  const [emailSubject, setEmailSubject] = useState('Welcome to LogifyX');
  const [emailBody, setEmailBody] = useState('Thank you for joining LogifyX. We are glad to have you with us.');
  const [emailSendBusy, setEmailSendBusy] = useState(false);
  const [emailSendResult, setEmailSendResult] = useState<any>(null);
  const emailTemplates: Record<string,{label:string;subject:string;body:string}> = {
    welcome:{label:'Welcome to LogifyX',subject:'Welcome to LogifyX',body:'Hello {{name}},\n\nWelcome to LogifyX! Your account is ready. Explore our marketplace and enjoy a simple, secure shopping experience.\n\nVisit https://www.logifyx.xyz/\n\nThe LogifyX Team'},
    order_received:{label:'Order received',subject:'We received your LogifyX order',body:'Hello {{name}},\n\nWe have received your order {{orderId}} for {{productName}}.\nOrder amount: {{orderAmount}}\nOrder date: {{orderDate}}\nCurrent status: {{orderStatus}}\n\nYou can check its progress from your LogifyX account. Thank you for choosing LogifyX.'},
    payment_confirmed:{label:'Payment confirmed',subject:'Your LogifyX payment is confirmed',body:'Hello {{name}},\n\nPayment for order {{orderId}} ({{productName}}) has been confirmed.\nAmount: {{orderAmount}}\n\nSign in to LogifyX to view your order details.'},
    order_processing:{label:'Order processing',subject:'Your LogifyX order is being processed',body:'Hello {{name}},\n\nYour order {{orderId}} for {{productName}} is now being processed.\nAmount: {{orderAmount}}\nStatus: {{orderStatus}}\n\nWe will keep you updated.'},
    order_cancelled:{label:'Order cancelled',subject:'An update about your LogifyX order',body:'Hello {{name}},\n\nYour order {{orderId}} for {{productName}} has been cancelled.\nAmount: {{orderAmount}}\nStatus: {{orderStatus}}\n\nPlease sign in to your account to review the order details or contact support if you need help.'},
    order_delivered:{label:'Order delivered',subject:'Your LogifyX order has been delivered',body:'Hello {{name}},\n\nYour LogifyX order has been marked as delivered. Please sign in to view your purchase details.'},
    refund_processed:{label:'Refund processed',subject:'Your LogifyX refund has been processed',body:'Hello {{name}},\n\nYour refund has been processed and returned to your LogifyX wallet. Sign in to view your updated wallet balance and transaction history.'},
    wallet_funded:{label:'Wallet funded',subject:'Your LogifyX wallet has been funded',body:'Hello {{name}},\n\nYour LogifyX wallet funding has been confirmed. Sign in to view your available balance.'},
    wallet_debit:{label:'Wallet debit / purchase',subject:'A transaction on your LogifyX wallet',body:'Hello {{name}},\n\nA purchase has been charged to your LogifyX wallet for order {{orderId}}.\nProduct: {{productName}}\nAmount: {{orderAmount}}\nStatus: {{orderStatus}}\n\nSign in to view your wallet and order history.'},
    service_update:{label:'Service update',subject:'An update from LogifyX',body:'Hello {{name}},\n\nWe have an update about LogifyX services. Please sign in to your account for the latest information.'},
    general_notice:{label:'General customer notice',subject:'Important notice from LogifyX',body:'Hello {{name}},\n\nWe are contacting you with an important update from LogifyX.\n\nPlease sign in to your account or contact our support team if you need assistance.\n\nThe LogifyX Team'},
    promotion:{label:'Promotion / announcement',subject:'News and offers from LogifyX',body:'Hello {{name}},\n\nWe have news to share with you from LogifyX. Visit our marketplace to see the latest updates.'}
  };
  const [productId, setProductId] = useState('1');
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [notes, setNotes] = useState('');
  const [csv, setCsv] = useState('');
  const [stockLines, setStockLines] = useState('');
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
  const [supportInboxLastSeen, setSupportInboxLastSeen] = useState(() => {
    try { return Number(window.localStorage.getItem('logifyx-support-inbox-last-seen-' + user.userId) || 0); } catch { return 0; }
  });
  const unreadSupportCount = adminSupportTickets.reduce((count, ticket) => count + (ticket.messages || []).filter(item => item.sender === 'customer' && new Date(item.createdAt).getTime() > supportInboxLastSeen).length, 0);
  const openAdminSupportInbox = () => {
    const now = Date.now();
    setSupportInboxLastSeen(now);
    try { window.localStorage.setItem('logifyx-support-inbox-last-seen-' + user.userId, String(now)); } catch {}
    navigateToTab('supportInbox');
  };
  const [supportDraft, setSupportDraft] = useState('');
  useEffect(() => { if (initialSupportMessage) setSupportDraft(initialSupportMessage); }, [initialSupportMessage]);
  const [adminReply, setAdminReply] = useState('');
  const supportReplySuggestions = [
    'Thank you for contacting LogifyX. We are checking this for you and will update you shortly.',
    'Your payment is being reviewed. Please allow us a little time to confirm the transaction.',
    'Please share your order ID or payment reference so we can investigate this accurately.',
    'We have received your request and our team is working on it. We will keep you updated here.',
    'Your order is currently being processed. We will notify you as soon as there is an update.',
    'This issue has been resolved. Please refresh your dashboard and check again.',
    'We are sorry for the inconvenience. Thank you for your patience while we work to resolve this.'
  ];
  const [imageBusy, setImageBusy] = useState(false);
  const [fileBusy, setFileBusy] = useState(false);
  const [digitalFilePath, setDigitalFilePath] = useState('');
  const [digitalFileName, setDigitalFileName] = useState('');
  const [managedProducts, setManagedProducts] = useState<Array<{ id: number; name: string; category: string; price: number; description: string; imageUrl: string; oldPrice?: number; badge?: string; tag?: string; duration?:string; warranty?:string; published: boolean; featured: boolean }>>([]);
  const [editProduct, setEditProduct] = useState({ id: 'new', name: '', category: 'Business', price: '', description: '', imageUrl: '', oldPrice: '', badge: '', tag: 'DIGITAL PRODUCT', duration:'', warranty:'', published: true, featured: false });
  const fileRef = useRef<HTMLInputElement>(null);
  const stockFilesRef = useRef<HTMLInputElement>(null);
  const inventoryCatalog = [...catalog, ...managedProducts.filter(product => !catalog.some(item => item.id === product.id)).map(product => ({ id: product.id, name: product.name }))];

  const manageCustomerBoostCancellation = async (order:any) => {
    const action=order.cancelRequested?'check':'cancel';
    setCustomerBoostActions(current=>({...current,[order.id]:action}));
    setCustomerBoostMessages(current=>({...current,[order.id]:''}));
    try{
      const {data}=await api.post('/api/xclusiveplugs/boost-cancel',{orderId:order.id,action});
      setCustomerBoostMessages(current=>({...current,[order.id]:data.message||'Cancellation status updated.'}));
      const [history,wallet]=await Promise.all([api.get('/api/xclusiveplugs/boost-orders'),api.get('/api/wallet')]);
      setCustomerBoostOrders(Array.isArray(history.data?.orders)?history.data.orders:[]);
      setWalletBalance(Number(wallet.data?.balanceKobo)||0);
      setBonusBalanceKobo(Number(wallet.data?.bonusBalanceKobo)||0);
      setWalletTransactions(Array.isArray(wallet.data?.transactions)?wallet.data.transactions:[]);
      setWalletReservedKobo(Number(wallet.data?.reservedKobo)||0);
      setWalletSpentThisMonthKobo(Number(wallet.data?.spentThisMonthKobo)||0);
    }catch(error){
      setCustomerBoostMessages(current=>({...current,[order.id]:'This service is temporarily unavailable. Please try again later or contact support.'}));
    }finally{
      setCustomerBoostActions(current=>{const next={...current};delete next[order.id];return next;});
    }
  };

  const cancelCustomerOrder = async (order: Order) => {
    if (!window.confirm('Cancel this unpaid order? Its reserved stock will be released. Orders with submitted payment references cannot be cancelled automatically.')) return;
    setBusy(true);
    try {
      const result = await api.post('/api/account/order-action', { orderId: order.id });
      setMessage(result.data?.message || 'Order cancelled.');
      setSelectedOrder(null);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Order cancellation could not be completed safely.');
    } finally { setBusy(false); }
  };

  const load = async () => {
    setBusy(true);
    try {
      // Verify Admin first; customer history must not delay the owner controls.
      let adminAllowed = false;
      try {
        const adminResponse = await api.get('/api/admin/access');
        adminAllowed = isAdminEmail && Boolean(adminResponse.data.allowed);
        setAdmin(adminAllowed);
        if (adminAllowed) navigateToTab('dashboard');
        setAdminAccessChecked(true);
        if (isAdminEmail && !adminAllowed) setMessage('Administrator sign-in could not be verified. Please sign in again.');
      } catch {
        setAdmin(false);
        setAdminAccessChecked(true);
        if (isAdminEmail) setMessage('Admin verification is temporarily unavailable. Please refresh in a moment.');
      }
      if (!adminAllowed) {
        // Customer-only data must never delay the administrator dashboard.
        const customerTasks = await Promise.allSettled([api.get('/api/account'), api.get('/api/esimtrade/orders'), api.get('/api/support-tickets'), api.get('/api/products'), api.get('/api/xclusiveplugs/logs-orders'), api.get('/api/xclusiveplugs/boost-orders'), api.get('/api/wallet'), api.get('/api/numbers/orders')]);
        const [accountResult, esimResult, supportResult, productsResult, logsResult, boostResult, walletResult, numberOrdersResult] = customerTasks;
        if (accountResult.status === 'fulfilled') setOrders(accountResult.value.data.orders ?? []); else { setOrders([]); setMessage('Account history could not be loaded. Please refresh and try again.'); }
        if (esimResult.status === 'fulfilled') setEsimOrders(Array.isArray(esimResult.value.data?.orders) ? esimResult.value.data.orders : []); else setEsimOrders([]);
        if (numberOrdersResult.status === 'fulfilled') setNumberOrders(Array.isArray(numberOrdersResult.value.data?.orders) ? numberOrdersResult.value.data.orders : []); else setNumberOrders([]);
        setNumberOrdersBusy(false);
        setEsimOrdersBusy(false);
        if (supportResult.status === 'fulfilled') setSupportTickets(supportResult.value.data.tickets ?? []); else setSupportTickets([]);
        if (productsResult.status === 'fulfilled') setProductCatalog(productsResult.value.data.products ?? []); else setProductCatalog([]);
        if (logsResult.status === 'fulfilled') setLogsOrders(Array.isArray(logsResult.value.data?.orders) ? logsResult.value.data.orders : []); else setLogsOrders([]);
        setLogsOrdersBusy(false);
        if (boostResult.status === 'fulfilled') setCustomerBoostOrders(Array.isArray(boostResult.value.data?.orders) ? boostResult.value.data.orders : []); else setCustomerBoostOrders([]);
        if (walletResult.status === 'fulfilled') { setWalletBalance(Number(walletResult.value.data.balanceKobo) || 0); setBonusBalanceKobo(Number(walletResult.value.data.bonusBalanceKobo)||0); setWalletReservedKobo(Number(walletResult.value.data.reservedKobo) || 0); setWalletSpentThisMonthKobo(Number(walletResult.value.data.spentThisMonthKobo) || 0); setWalletLifetimeDepositedKobo(Number(walletResult.value.data.lifetimeDepositedKobo)||0); setWalletLifetimeSpentKobo(Number(walletResult.value.data.lifetimeSpentKobo)||0); setWalletLifetimeRefundedKobo(Number(walletResult.value.data.lifetimeRefundedKobo)||0); setWalletReconciliationDeltaKobo(Number(walletResult.value.data.reconciliationDeltaKobo)||0); setWalletReconciliationStatus(String(walletResult.value.data.reconciliationStatus||'needs_review')); setWalletTransactions(walletResult.value.data.transactions ?? []); } else setMessage('Wallet details could not be loaded. Please refresh.');
        // Supplier reconciliation can finalize reservations; refresh the authoritative wallet after polling.
        if (boostResult.status === 'fulfilled') { try { const refreshedWallet = await api.get('/api/wallet'); setWalletBalance(Number(refreshedWallet.data?.balanceKobo)||0); setBonusBalanceKobo(Number(refreshedWallet.data?.bonusBalanceKobo)||0); setWalletReservedKobo(Number(refreshedWallet.data?.reservedKobo)||0); setWalletSpentThisMonthKobo(Number(refreshedWallet.data?.spentThisMonthKobo)||0); setWalletLifetimeDepositedKobo(Number(refreshedWallet.data?.lifetimeDepositedKobo)||0); setWalletLifetimeSpentKobo(Number(refreshedWallet.data?.lifetimeSpentKobo)||0); setWalletLifetimeRefundedKobo(Number(refreshedWallet.data?.lifetimeRefundedKobo)||0); setWalletReconciliationDeltaKobo(Number(refreshedWallet.data?.reconciliationDeltaKobo)||0); setWalletReconciliationStatus(String(refreshedWallet.data?.reconciliationStatus||'needs_review')); setWalletTransactions(refreshedWallet.data?.transactions??[]); } catch {} }
      } else {
        // Load the admin workspace datasets concurrently. Previously these were
        // fetched only after seven customer requests had completed in sequence.
        const tasks = await Promise.allSettled([api.get('/api/admin/xclusiveplugs/logs-reconciliation'), api.get('/api/admin/xclusiveplugs/boost-reconciliation'), api.get('/api/admin/orders'), api.get('/api/admin/esim-payments'), api.get('/api/admin/users'), api.get('/api/admin/wallet-topups'), api.get('/api/admin/products'), api.get('/api/admin-support-tickets'), api.get('/api/admin/inventory')]);
        const [logsQ, boostQ, ordersQ, esimQ, usersQ, topupsQ, productsQ, supportQ, inventoryQ] = tasks;
        if (logsQ.status === 'fulfilled') { setLogsReconciliation(Array.isArray(logsQ.value.data?.orders) ? logsQ.value.data.orders : []); setLogsSupplierHistory(Array.isArray(logsQ.value.data?.supplierOrders) ? logsQ.value.data.supplierOrders : []); setLogsReconciliationError(''); } else { setLogsReconciliation([]); setLogsReconciliationError('The reconciliation queue could not be loaded.'); }
        setLogsReconciliationBusy(false);
        if (boostQ.status === 'fulfilled') { setBoostReconciliation(Array.isArray(boostQ.value.data?.orders) ? boostQ.value.data.orders : []); setBoostSupplierHistory(Array.isArray(boostQ.value.data?.supplierOrders) ? boostQ.value.data.supplierOrders : []); setBoostReconciliationError(''); } else { setBoostReconciliation([]); setBoostReconciliationError('Boost reconciliation queue could not be loaded.'); }
        setBoostReconciliationBusy(false);
        if (ordersQ.status === 'fulfilled') setAdminOrders(ordersQ.value.data.orders ?? []); else setAdminOrders([]);
        if (esimQ.status === 'fulfilled') setAdminEsimPayments(Array.isArray(esimQ.value.data.orders) ? esimQ.value.data.orders : []); else setAdminEsimPayments([]);
        if (usersQ.status === 'fulfilled') setAppwriteUsers(usersQ.value.data.users ?? []); else { setAppwriteUsers([]); setMessage('Admin access is active, but the Appwrite user directory could not be loaded. Check the API key users.read scope.'); }
        if (topupsQ.status === 'fulfilled') setBankTopups(topupsQ.value.data.requests ?? []); else setBankTopups([]);
        if (productsQ.status === 'fulfilled') setManagedProducts(productsQ.value.data.products ?? []); else setManagedProducts([]);
        if (supportQ.status === 'fulfilled') setAdminSupportTickets(supportQ.value.data.tickets ?? []); else setAdminSupportTickets([]);
        if (inventoryQ.status === 'fulfilled') setInventory(inventoryQ.value.data.items ?? []); else { setInventory([]); setMessage('Admin access is active, but inventory could not be loaded. Check owner permissions and refresh.'); }
      }
    } finally { setBusy(false); }
  };
  useEffect(() => { void load(); }, []);
  // Keep the existing support conversation open as a lightweight live chat:
  // refresh customer messages and admin replies while the relevant inbox is visible.
  useEffect(() => {
    if ((!admin && tab !== 'support')) return;
    let active = true;
    const refreshConversation = async () => {
      try {
        const result = await api.get(admin ? '/api/admin-support-tickets' : '/api/support-tickets');
        if (!active) return;
        if (admin) {
          const tickets = Array.isArray(result.data?.tickets) ? result.data.tickets : [];
          setAdminSupportTickets(tickets);
          if (tab === 'supportInbox') {
            const now = Date.now();
            setSupportInboxLastSeen(now);
            try { window.localStorage.setItem('logifyx-support-inbox-last-seen-' + user.userId, String(now)); } catch {}
          }
        } else setSupportTickets(Array.isArray(result.data?.tickets) ? result.data.tickets : []);
      } catch {
        // Keep the last successfully loaded messages visible during brief network interruptions.
      }
    };
    void refreshConversation();
    const timer = window.setInterval(() => { void refreshConversation(); }, 8000);
    return () => { active = false; window.clearInterval(timer); };
  }, [admin, tab, user.userId]);
  useEffect(() => {
    if (admin || tab !== 'wallet') return;
    let active = true;
    const refreshWalletAfterSupplierCheck = async () => {
      try {
        // Reconcile live Boost Socials statuses first, then read the authoritative wallet totals.
        await api.get('/api/xclusiveplugs/boost-orders');
        const result = await api.get('/api/wallet');
        if (!active) return;
        setWalletBalance(Number(result.data?.balanceKobo) || 0);
        setBonusBalanceKobo(Number(result.data?.bonusBalanceKobo)||0);
        setWalletReservedKobo(Number(result.data?.reservedKobo) || 0);
        setWalletSpentThisMonthKobo(Number(result.data?.spentThisMonthKobo) || 0);
        setWalletLifetimeDepositedKobo(Number(result.data?.lifetimeDepositedKobo)||0);
        setWalletLifetimeSpentKobo(Number(result.data?.lifetimeSpentKobo)||0);
        setWalletLifetimeRefundedKobo(Number(result.data?.lifetimeRefundedKobo)||0);
        setWalletReconciliationDeltaKobo(Number(result.data?.reconciliationDeltaKobo)||0);
        setWalletReconciliationStatus(String(result.data?.reconciliationStatus||'needs_review'));
        setWalletTransactions(Array.isArray(result.data?.transactions) ? result.data.transactions : []);
      } catch {
        // Keep the last successfully loaded wallet values visible if supplier status is unavailable.
      }
    };
    void refreshWalletAfterSupplierCheck();
    return () => { active = false; };
  }, [tab, admin]);
  const loadPriceControls = async () => {
    setPriceBusy(true);
    setPriceError('');
    try { const r=await api.get('/api/admin/price-controls'); setPriceControls(Array.isArray(r.data.products)?r.data.products:[]); setNumbersMarginDraft(r.data.numbersMarginPercent == null ? '' : String(r.data.numbersMarginPercent)); setBoostMarginDraft(r.data.boostMarginPercent == null ? '' : String(r.data.boostMarginPercent)); setRentalsMarginDraft(r.data.rentalsMarginPercent == null ? '' : String(r.data.rentalsMarginPercent)); setLogsMarginDraft(r.data.logsMarginPercent == null ? '35' : String(r.data.logsMarginPercent)); setPriceDrafts(Object.fromEntries((r.data.products??[]).map((p:any)=>[p.id,String(p.sellingPrice??0)]))); }
    catch(e){const detail=e instanceof Error?e.message:'Price controls could not be loaded.';setPriceError(detail);setMessage(detail);}
    finally{setPriceBusy(false);}
  };
  const savePriceControl = async (id:string, patch:Record<string,unknown>) => {
    setPriceBusy(true);
    try { await api.patch('/api/admin/price-controls', {id,...patch}); await loadPriceControls(); setMessage('Price control updated.'); }
    catch(e){setMessage(e instanceof Error?e.message:'Price control update failed.');}
    finally{setPriceBusy(false);}
  };
  const loadEsimPricing = async () => {
    setEsimPricingBusy(true);
    try {
      const r = await api.get('/api/admin/esim-pricing');
      const settings = r.data?.settings ?? null;
      setEsimPricing(settings);
      setEsimMarginDraft(settings?.marginPercent == null ? '' : String(settings.marginPercent));
      setEsimRateOverrideDraft(settings?.exchangeRateOverrideNgnPerUsd == null ? '' : String(settings.exchangeRateOverrideNgnPerUsd));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'eSIM pricing settings could not be loaded.');
    } finally { setEsimPricingBusy(false); }
  };
  const saveEsimPricing = async () => {
    setEsimPricingBusy(true);
    try {
      const r = await api.patch('/api/admin/esim-pricing', {
        marginPercent: Number(esimMarginDraft),
        exchangeRateOverrideNgnPerUsd: esimRateOverrideDraft.trim() === '' ? null : Number(esimRateOverrideDraft),
      });
      setMessage('eSIM pricing settings saved. Customer purchases remain disabled until checkout and fulfilment are verified.');
      await loadEsimPricing();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'eSIM pricing settings could not be saved.');
    } finally { setEsimPricingBusy(false); }
  };
  const loadRevenue = async () => {
    setPriceBusy(true);
    try { const r=await api.get('/api/admin/revenue'); setRevenueOrders(Array.isArray(r.data.orders)?r.data.orders:[]); }
    catch(e){setMessage(e instanceof Error?e.message:'Revenue data could not be loaded.');}
    finally{setPriceBusy(false);}
  };
  const loadFinance = async () => { setFinanceBusy(true); try { const r=await api.get('/api/admin/finance'); setFinanceData(r.data || null); } catch(e) { setMessage(e instanceof Error ? e.message : 'Finance data could not be loaded.'); } finally { setFinanceBusy(false); } };
  useEffect(() => { if(admin && tab==='promos') void loadPromoAdmin(); }, [tab, admin]);
  useEffect(() => { if(!admin && user?.userId) api.get('/api/promo/personal').then(({data})=>setPersonalPromo(data?.configured?data:null)).catch(()=>setPersonalPromo(null)); }, [admin, user?.userId]);
  useEffect(() => { if(admin && tab==='logsPrice') { void loadPriceControls(); void loadEsimPricing(); } if(admin && (tab==='revenue' || tab==='dashboard')) void loadRevenue(); if(admin && tab==='finance') void loadFinance(); }, [tab, admin]);

  const reviewOrder = async (reference: string, action: 'approve' | 'reject') => {
    const order = adminOrders.find(item => item.id === reference);
    if (!order) return;
    const retryingFulfilment = order.status === 'paid' && order.fulfillmentStatus === 'awaiting_stock';
    const confirmation = action === 'approve'
      ? retryingFulfilment
        ? 'Payment is already approved. Retry delivery using newly available inventory for this order?'
        : 'Have you personally confirmed the exact payment has arrived in your OPay account? Only approve after checking your OPay transaction history.'
      : 'Reject this payment submission?';
    if (!window.confirm(confirmation)) return;
    setBusy(true);
    try {
      const result = await api.post(`/api/admin/orders/${encodeURIComponent(reference)}/${action}`, {});
      setMessage(action === 'approve'
        ? (retryingFulfilment
          ? (result.data.fulfillmentStatus === 'delivered' ? 'Order fulfilment completed using newly available stock.' : 'Order remains awaiting stock.')
          : (result.data.fulfillmentStatus === 'delivered' ? 'Payment approved and order fulfilled.' : 'Payment approved. Order is awaiting stock.'))
        : 'Payment submission rejected.');
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Order review could not be completed.');
    } finally { setBusy(false); }
  };

  const submitBankTransfer = async () => {
    const amount = Number(topupAmount);
    if (!Number.isSafeInteger(amount) || amount < 100 || amount > 5000000) {
      setMessage('Enter an amount between ₦100 and ₦5,000,000.');
      return;
    }
    if (transferReference.trim().length < 5) {
      setMessage('Enter the transfer reference from your bank receipt.');
      return;
    }
    setWalletBusy(true);
    try {
      await api.post('/api/wallet', { action: 'bank-transfer-submit', amount, transferReference: transferReference.trim(), ...(promoCode.trim()?{promoCode:promoCode.trim().toUpperCase()}:{}) });
      setTransferReference('');
      setPromoCode('');
      setShowBankTransfer(false);
      setMessage('Your bank-transfer request has been submitted. Your wallet will be credited after the owner verifies the payment.');
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Your bank-transfer request could not be submitted.');
    } finally { setWalletBusy(false); }
  };
  const reviewWalletTopup = async (reference: string, action: 'approve' | 'reject') => {
    const confirmation = action === 'approve'
      ? 'Have you personally confirmed the exact amount has arrived in the OPay account? Approving will credit the customer wallet.'
      : 'Reject this wallet funding request?';
    if (!window.confirm(confirmation)) return;
    setBusy(true);
    try {
      await api.post('/api/admin/wallet-topups', { reference, action });
      setMessage(action === 'approve' ? 'Wallet funding approved and credited.' : 'Wallet funding request rejected.');
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Wallet request review failed.');
    } finally { setBusy(false); }
  };
  const loadPromoAdmin = async () => {
    setPromoAdminBusy(true);
    try { const {data}=await api.get('/api/admin/promo-codes'); setPromoAdminCodes(data.codes||[]); setPromoAdminClaims(data.claims||[]); if(data.personalDefaults){setPromoAdminReward(String(Number(data.personalDefaults.rewardKobo)/100));setPromoAdminMinimum(String(Number(data.personalDefaults.minimumDepositKobo)/100));} }
    catch(e){setMessage(e instanceof Error?e.message:'Promo codes could not be loaded.');}
    finally{setPromoAdminBusy(false);}
  };
  const savePersonalPromoDefaults = async () => {
    const rewardKobo=Math.round(Number(promoAdminReward)*100),minimumDepositKobo=Math.round(Number(promoAdminMinimum)*100);
    if(!Number.isSafeInteger(rewardKobo)||rewardKobo<1||!Number.isSafeInteger(minimumDepositKobo)||minimumDepositKobo<0){setMessage('Enter valid Naira amounts for personal promo defaults.');return;}
    setPromoAdminBusy(true);
    try{await api.post('/api/admin/promo-codes',{action:'set-personal-defaults',rewardKobo,minimumDepositKobo});setMessage('Automatic personal promo-code defaults saved.');}
    catch(e){setMessage(e instanceof Error?e.message:'Personal promo defaults could not be saved.');}
    finally{setPromoAdminBusy(false);}
  };
  const savePromoAdmin = async (bulk:boolean) => {
    const rewardKobo=Math.round(Number(promoAdminReward)*100), minimumDepositKobo=Math.round(Number(promoAdminMinimum)*100);
    if(!Number.isSafeInteger(rewardKobo)||rewardKobo<1||!Number.isSafeInteger(minimumDepositKobo)||minimumDepositKobo<0){setMessage('Enter valid Naira amounts for the reward and minimum deposit.');return;}
    setPromoAdminBusy(true);
    try{
      const body:any={action:bulk?'bulk':'create',rewardKobo,minimumDepositKobo,quantity:bulk?Number(promoAdminQuantity):1,usageLimit:promoAdminLimit?Number(promoAdminLimit):null,expiresAt:promoAdminExpiry?new Date(promoAdminExpiry).toISOString():null};
      if(!bulk&&promoAdminCustom.trim())body.code=promoAdminCustom.trim().toUpperCase();
      const {data}=await api.post('/api/admin/promo-codes',body);
      setMessage('Created '+data.created+' promo code(s).');setPromoAdminCustom('');await loadPromoAdmin();
    }catch(e){setMessage(e instanceof Error?e.message:'Promo codes could not be created.');}
    finally{setPromoAdminBusy(false);}
  };
  const editPromoCode = async (promo:any) => {
    const reward=window.prompt('Reward in whole Naira (₦):',String(Math.round(Number(promo.rewardKobo)/100)));
    if(reward===null)return;
    const minimum=window.prompt('Minimum deposit in whole Naira (₦):',String(Math.round(Number(promo.minimumDepositKobo)/100)));
    if(minimum===null)return;
    const limit=window.prompt('Usage limit (leave blank for unlimited):',promo.usageLimit==null?'':String(promo.usageLimit));
    if(limit===null)return;
    const expiry=window.prompt('Expiry date/time (ISO format), or leave blank for no expiry:',promo.expiresAt||'');
    if(expiry===null)return;
    const rewardKobo=Math.round(Number(reward)*100),minimumDepositKobo=Math.round(Number(minimum)*100);
    if(!Number.isSafeInteger(rewardKobo)||rewardKobo<1||!Number.isSafeInteger(minimumDepositKobo)||minimumDepositKobo<0||(limit.trim()&&!Number.isSafeInteger(Number(limit)))||(expiry.trim()&&Number.isNaN(Date.parse(expiry)))){setMessage('One or more promo settings are invalid.');return;}
    setPromoAdminBusy(true);
    try{await api.post('/api/admin/promo-codes',{action:'update',id:promo.id,rewardKobo,minimumDepositKobo,usageLimit:limit.trim()?Number(limit):null,expiresAt:expiry.trim()?new Date(expiry).toISOString():null});setMessage('Promo code updated.');await loadPromoAdmin();}
    catch(e){setMessage(e instanceof Error?e.message:'Promo code could not be updated.');}
    finally{setPromoAdminBusy(false);}
  };
  const changePromoStatus = async (id:string,action:'activate'|'deactivate') => {
    setPromoAdminBusy(true);
    try{await api.post('/api/admin/promo-codes',{action,id});await loadPromoAdmin();}
    catch(e){setMessage(e instanceof Error?e.message:'Promo-code status could not be changed.');}
    finally{setPromoAdminBusy(false);}
  };
  const exportPromoCodes = () => {
    const rows=[['Code','Type','Reward (kobo)','Minimum deposit (kobo)','Usage count','Usage limit','Active','Expiry','Owner ID'],...promoAdminCodes.map(x=>[x.code,x.codeType,x.rewardKobo,x.minimumDepositKobo,x.usageCount,x.usageLimit??'',x.active?'yes':'no',x.expiresAt??'',x.ownerId??''])];
    const csv=rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='logifyx-promo-codes.csv';link.click();URL.revokeObjectURL(url);
  };
  const loadEsimTradeBalance = async () => {
    setEsimTradeBalanceBusy(true);
    setEsimTradeBalanceError('');
    try {
      const result = await api.get('/api/esimtrade/balance');
      const amount = Number(result.data?.balance);
      if (!Number.isFinite(amount) || amount < 0) throw new Error('eSIMTrade balance response did not contain a valid USD balance.');
      setEsimTradeBalance({ balance: amount, currency: 'USD', fetchedAt: new Date().toISOString() });
    } catch (error) {
      setEsimTradeBalanceError(error instanceof Error ? error.message : 'eSIMTrade wallet balance could not be loaded.');
    } finally {
      setEsimTradeBalanceBusy(false);
    }
  };
  const loadProviderWallet = async () => {
    setProviderWalletBusy(true);
    setProviderWalletError('');
    try {
      const result = await api.get('/api/xclusiveplugs/wallet');
      const root = result.data;
      const findBalance = (value: any, depth = 0): { balance: number; currency: string } | null => {
        if (depth > 5 || value == null) return null;
        if (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))) {
          const amount = Number(value);
          return Number.isFinite(amount) && amount >= 0 ? { balance: amount, currency: 'NGN' } : null;
        }
        if (typeof value !== 'object') return null;
        for (const key of ['balance', 'wallet_balance', 'walletBalance', 'available_balance', 'availableBalance', 'amount', 'funds', 'credit']) {
          if (value[key] !== undefined && value[key] !== null && value[key] !== '') {
            const amount = Number(value[key]);
            if (Number.isFinite(amount) && amount >= 0) return { balance: amount, currency: String(value.currency || value.currency_code || 'NGN').toUpperCase() };
          }
        }
        for (const key of ['data', 'result', 'wallet', 'user']) {
          const found = findBalance(value[key], depth + 1);
          if (found) return { ...found, currency: String(value.currency || found.currency || 'NGN').toUpperCase() };
        }
        return null;
      };
      const parsed = findBalance(root);
      if (!parsed) throw new Error('XclusivePlugs balance response did not contain a numeric wallet balance.');
      setXclusiveBalance({ ...parsed, fetchedAt: root?.fetchedAt || new Date().toISOString() });
    } catch (error) {
      setProviderWalletError(error instanceof Error ? error.message : 'Provider wallet balance could not be loaded.');
    } finally {
      setProviderWalletBusy(false);
    }
  };
  const loadSmsPanel = async (country = smsCountry) => {
    setSmsBusy(true); setSmsError('');
    try {
      const [countriesResult, balanceResult] = await Promise.all([
        api.get('/api/xclusiveplugs/sms-countries'),
        api.get('/api/xclusiveplugs/wallet'),
      ]);
      const payload = countriesResult.data;
      const list = Array.isArray(payload?.data) ? payload.data : [];
      setSmsCountries(list);
      setXclusiveBalance(balanceResult.data?.data ?? balanceResult.data);
      setSmsBalance(balanceResult.data);
      if (country) {
        const serviceResult = await api.get('/api/xclusiveplugs/sms-services?country_id=' + encodeURIComponent(country));
        setSmsServices(serviceResult.data?.data ?? serviceResult.data);
      } else {
        setSmsServices(null);
      }
    } catch (e) {
      setSmsError(e instanceof Error ? e.message : 'XclusivePlugs SMS catalogue could not be loaded.');
    } finally { setSmsBusy(false); }
  };
  const loadSurePlugBalance = async () => {
    setSurePlugBalanceBusy(true); setSurePlugBalanceError('');
    try {
      const result = await api.get('/api/surepluglogs/balance');
      const root = result.data;
      const amount = Number(root?.balance);
      if (!Number.isFinite(amount) || amount < 0) throw new Error('SurePlugLogs balance response did not contain a valid numeric amount.');
      setSurePlugBalance({ balance: amount, currency: typeof root?.currency === 'string' ? root.currency.toUpperCase() : null, currencyVerified: root?.currencyVerified === true, fetchedAt: root?.fetchedAt || new Date().toISOString() });
    } catch (error) {
      setSurePlugBalanceError(error instanceof Error ? error.message : 'Server 2 provider balance could not be loaded.');
    } finally { setSurePlugBalanceBusy(false); }
  };
  const loadSurePlugDiagnostics = async () => {
    setSurePlugBusy(true); setSurePlugError('');
    try {
      const read = async (action: string, query = '') => {
        try {
          const result = await api.get('/api/surepluglogs/' + action + query);
          return { ok: true, data: result.data } as const;
        } catch (error) {
          return { ok: false, error: error instanceof Error ? error.message : 'Request failed.' } as const;
        }
      };
      const [accounts, balance, countries] = await Promise.all([
        read('accounts'), read('balance'), read('countries')
      ]);
      const countryPayload: any = countries.ok ? countries.data : null;
      const countrySource = countryPayload?.data ?? countryPayload?.countries ?? countryPayload;
      const countryRows = Array.isArray(countrySource)
        ? countrySource
        : countrySource && typeof countrySource === 'object'
          ? Object.entries(countrySource).map(([id, name]) => ({ id, name }))
          : [];
      const validCountries = countryRows
        .map((item: any) => ({ id: String(item?.id ?? item?.country_id ?? ''), name: String(item?.name ?? item?.country ?? item?.country_name ?? '') }))
        .filter((item: any) => /^[A-Za-z0-9_-]{1,40}$/.test(item.id));
      const serviceResults = await Promise.all(validCountries.map(async (country: any) => ({
        country,
        ...(await read('services', '?country=' + encodeURIComponent(country.id)))
      })));
      const services = {
        ok: serviceResults.length > 0 && serviceResults.every((item: any) => item.ok),
        countriesChecked: serviceResults.length,
        results: serviceResults.map((item: any) => ({
          country: item.country,
          ok: item.ok,
          ...(item.ok ? { data: item.data } : { error: item.error })
        })),
        ...(serviceResults.length === 0 ? { error: countries.ok ? 'No usable country IDs were returned; services could not be queried.' : 'Countries failed, so country-specific service checks were skipped.' } : {})
      };
      const results = [['accounts', accounts], ['balance', balance], ['countries', countries], ['services', services]] as const;
      setSurePlugDiagnostics(Object.fromEntries(results));
      if (results.every(([, result]) => !result.ok)) setSurePlugError('All read-only checks failed. Confirm the provider API key and deployment configuration.');
    } finally { setSurePlugBusy(false); }
  };
  const loadSmmPanel = async (category = smmCategory) => {
    setSmmBusy(true); setSmmError('');
    try {
      const [categoriesResult, balanceResult] = await Promise.all([
        api.get('/api/xclusiveplugs-smm-categories'),
        api.get('/api/xclusiveplugs/wallet'),
      ]);
      const categories = Array.isArray(categoriesResult.data?.data) ? categoriesResult.data.data : [];
      setSmmCategories(categories);
      setXclusiveBalance(balanceResult.data?.data ?? balanceResult.data);
      const query = category ? '?category=' + encodeURIComponent(category) : '';
      const servicesResult = await api.get('/api/xclusiveplugs-smm-services' + (category ? '?category=' + encodeURIComponent(category) : ''));
      setSmmServices(Array.isArray(servicesResult.data?.data) ? servicesResult.data.data : []);
    } catch (e) {
      setSmmError(e instanceof Error ? e.message : 'XclusivePlugs SMM catalogue could not be loaded.');
    } finally { setSmmBusy(false); }
  };
  const loadProviderOrders = async () => {
    setProviderOrdersBusy(true); setProviderOrdersError('');
    try {
      const result = await api.get('/api/xclusiveplugs-orders');
      setProviderOrders({
        sms: Array.isArray(result.data?.sms) ? result.data.sms : [],
        smm: Array.isArray(result.data?.smm) ? result.data.smm : [],
      });
      try { const server2 = await api.get('/api/surepluglogs-order-action'); setSurePlugOrders(Array.isArray(server2.data?.orders) ? server2.data.orders : []); } catch { setSurePlugOrders([]); }
    } catch (e) {
      setProviderOrdersError(e instanceof Error ? e.message : 'Provider order history could not be loaded.');
    } finally { setProviderOrdersBusy(false); }
  };
  const loadProviderOrderDetail = async (kind: 'sms' | 'smm', orderId: string, provider?: 'surepluglogs' | 'xclusiveplugs') => {
    setProviderOrderDetailBusy(true); setProviderOrderDetailError(''); setProviderOrderDetail(null);
    try {
      const selectedProvider = provider || (surePlugOrders.some((item:any) => String(item.order_id) === String(orderId)) ? 'surepluglogs' : 'xclusiveplugs');
      const result = selectedProvider === 'surepluglogs'
        ? await api.get('/api/surepluglogs-order-action?id=' + encodeURIComponent(orderId))
        : await api.get('/api/xclusiveplugs-order-action?kind=' + kind + '&id=' + encodeURIComponent(orderId));
      setProviderOrderDetail({ kind, provider: selectedProvider, ...result.data?.order });
      if (!result.data?.order) throw new Error('Provider returned no order details.');
    } catch (e) {
      setProviderOrderDetailError(e instanceof Error ? e.message : 'Order details could not be loaded.');
    } finally { setProviderOrderDetailBusy(false); }
  };
  useEffect(() => {
    if (admin && tab === 'providerWallet') { void loadProviderWallet(); void loadSurePlugBalance(); void loadEsimTradeBalance(); }
    if (admin && tab === 'sms') void loadSmsPanel('');
    if (admin && tab === 'smm') void loadSmmPanel('');
    if (admin && (tab === 'sms' || tab === 'smm')) void loadProviderOrders();
  }, [admin, tab]);
  const runProviderOrderAction = async (action: 'cancel' | 'refund') => {
    if (!providerOrderDetail?.order_id || !providerOrderDetail?.kind) return;
    const prompt = action === 'cancel'
      ? 'Request supplier cancellation. The customer is credited only if the supplier confirms cancellation and the LogifyX wallet order can be matched.'
      : 'Process the customer wallet refund only after supplier cancellation has been confirmed. This cannot be reversed.';
    if (!window.confirm(prompt)) return;
    setProviderOrderActionBusy(true);
    try {
      const endpoint = providerOrderDetail.provider === 'surepluglogs' ? '/api/surepluglogs-order-action' : '/api/xclusiveplugs-order-action';
      const result = await api.post(endpoint, { kind: providerOrderDetail.kind, id: providerOrderDetail.order_id, action });
      setMessage(result.data?.message || 'Order action result received.');
      await loadProviderOrderDetail(providerOrderDetail.kind, providerOrderDetail.order_id, providerOrderDetail.provider === 'surepluglogs' ? 'surepluglogs' : 'xclusiveplugs');
      await loadProviderOrders();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The order action could not be completed safely.');
    } finally { setProviderOrderActionBusy(false); }
  };
  const manageAppwriteUser = async (userId: string, action: 'ban' | 'unban' | 'wallet-adjust') => {
    let payload: Record<string, unknown> = { userId, action };
    if (action === 'wallet-adjust') {
      const amountText = window.prompt('Enter the adjustment in whole Naira (₦). Positive = credit; negative = debit.');
      if (amountText === null) return;
      const amountNaira = Number(amountText.trim());
      if (!Number.isSafeInteger(amountNaira) || amountNaira === 0 || Math.abs(amountNaira) > 5000000) {
        setMessage('Enter a whole-number adjustment from ₦1 to ₦5,000,000. Use a negative amount only to debit.');
        return;
      }
      const reason = window.prompt('Enter the reason for this wallet adjustment (required):');
      if (reason === null) return;
      if (!reason.trim()) { setMessage('A reason is required. No wallet change was made.'); return; }
      payload = { ...payload, amountNaira, reason: reason.trim() };
    } else {
      if (!window.confirm(action === 'ban' ? 'Ban this customer account? They will no longer be able to sign in.' : 'Unban this customer account?')) return;
    }
    setBusy(true);
    try {
      await api.post('/api/admin/users', payload);
      // The adjustment is committed at this point. A later list-refresh failure
      // must never be reported as if the wallet transaction itself failed.
      setMessage(action === 'ban' ? 'Customer account banned.' : action === 'unban' ? 'Customer account unbanned.' : 'Wallet adjustment completed and recorded in the customer ledger.');
      try {
        const refreshed = await api.get('/api/admin/users');
        setAppwriteUsers(refreshed.data.users ?? []);
      } catch {
        setMessage(action === 'wallet-adjust'
          ? 'Wallet adjustment completed and recorded. The customer list could not refresh; reload the Users section to see the updated balance.'
          : 'Action completed, but the customer list could not refresh. Reload the Users section.');
      }
    } catch (e) { setMessage(e instanceof Error ? e.message : 'The user-management action failed.'); }
    finally { setBusy(false); }
  };
  const adminCustomers = useMemo(() => {
    const grouped = new Map<string, { email: string; orders: Order[]; joined: string; spend: number }>();
    adminOrders.forEach(order => {
      const email = (order.email || '').trim().toLowerCase();
      if (!email) return;
      const current = grouped.get(email) ?? { email, orders: [], joined: order.createdAt, spend: 0 };
      current.orders.push(order);
      current.spend += Number(order.amount) || 0;
      if (order.createdAt && (!current.joined || order.createdAt < current.joined)) current.joined = order.createdAt;
      grouped.set(email, current);
    });
    return [...grouped.values()].sort((a, b) => b.orders.length - a.orders.length);
  }, [adminOrders]);
  const visibleAdminCustomers = adminCustomers.filter(customer => customer.email.includes(userSearch.trim().toLowerCase()));
  const delivered = useMemo(() => orders.flatMap(order => order.deliveredAccounts.map(item => ({ ...item, orderId: order.id }))), [orders]);
  const productDetails = (id: number) => productCatalog.find(product => product.id === id);
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setMessage('Copied to clipboard.'); }
    catch { setMessage('Copy is unavailable in this browser. Select and copy the text instead.'); }
  };
  const saveManual = async () => {
    if (!account.trim()) { setMessage('Enter an account, credential or key.'); return; }
    setBusy(true);
    try {
      await api.post('/api/admin/inventory', { items: [{ productId: Number(productId), account, password, notes }] });
      setAccount(''); setPassword(''); setNotes(''); setMessage('Account added to available stock.'); await load();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save inventory.'); }
    finally { setBusy(false); }
  };
  const updateInventoryStatus = async (id: string, status: 'available' | 'unavailable') => {
    setBusy(true);
    try {
      await api.post('/api/admin/inventory', { action: 'status', id, status });
      setMessage(status === 'available' ? 'Inventory marked available.' : 'Inventory marked unavailable.');
      await load();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Inventory status could not be updated.'); }
    finally { setBusy(false); }
  };
  const removeInventoryItem = async (item: Inventory) => {
    if (!['available', 'unavailable'].includes(item.status)) return;
    if (!window.confirm('Permanently remove this unused inventory item? This cannot be undone.')) return;
    setBusy(true);
    try {
      await api.post('/api/admin/inventory', { action: 'delete', id: item.id });
      setMessage('Unused inventory item removed.');
      await load();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Inventory item could not be removed.'); }
    finally { setBusy(false); }
  };
  const uploadStockFiles = async (fileList?: FileList | null) => {
    const files=Array.from(fileList||[]);
    if(!files.length)return;
    if(files.length>100){setMessage('Select no more than 100 stock files at once.');return;}
    const allowed=new Set(['application/pdf','application/zip','application/x-zip-compressed','application/octet-stream','text/plain','application/epub+zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','image/jpeg','image/png','image/webp']);
    setBusy(true);
    const uploadedFileIds:string[]=[];
    let inventoryAttempted=false;
    try{
      const items=[];
      for(const file of files){
        const ext=file.name.toLowerCase().split('.').pop()||'';
        const mime=file.type||(ext==='pdf'?'application/pdf':ext==='zip'?'application/zip':ext==='txt'?'text/plain':ext==='png'?'image/png':['jpg','jpeg'].includes(ext)?'image/jpeg':ext==='webp'?'image/webp':'application/octet-stream');
        if(!allowed.has(mime)||file.size>10*1024*1024)throw new Error(file.name+': unsupported file type or larger than 10 MB.');
        const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
        const contentHash=Array.from(new Uint8Array(digest)).map(byte=>byte.toString(16).padStart(2,'0')).join('');
        const uploaded=await profileStorage.createFile({
          bucketId:'logifyx_product_images',fileId:ID.unique(),file,
          permissions:[Permission.read(Role.user(user.userId))]
        });
        uploadedFileIds.push(uploaded.$id);
        items.push({productId:Number(productId),account:file.name,password:'',notes:'',filePath:'logifyx_product_images:'+uploaded.$id,fileName:uploaded.name||file.name,fileMimeType:mime,contentHash});
      }
      inventoryAttempted=true;
      const result=await api.post('/api/admin/inventory',{items});
      const duplicateIndexes=new Set((result.data.duplicates||[]).map((value:string)=>Number(String(value).match(/Row (\d+)/)?.[1])-1).filter((index:number)=>Number.isInteger(index)&&index>=0));
      await Promise.all([...duplicateIndexes].map(index=>profileStorage.deleteFile({bucketId:'logifyx_product_images',fileId:uploadedFileIds[index]}).catch(()=>{})));
      setMessage(result.data.message||((result.data.added||0)+' file(s) added to stock.'));
      if(stockFilesRef.current)stockFilesRef.current.value='';
      await load();
    }catch(error){if(!inventoryAttempted)await Promise.all(uploadedFileIds.map(fileId=>profileStorage.deleteFile({bucketId:'logifyx_product_images',fileId}).catch(()=>{})));setMessage(error instanceof Error?error.message:'Stock files could not be uploaded.');}
    finally{setBusy(false);}
  };
  const importStockLines = async () => {
    const lines = stockLines.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!lines.length || lines.length > 100) { setMessage('Text stock upload must contain 1–100 non-empty lines.'); return; }
    const items = lines.map(account => ({ productId: Number(productId), account, password: '', notes: '' }));
    setBusy(true);
    try {
      const result = await api.post('/api/admin/inventory', { items });
      setStockLines('');
      setMessage(result.data.message || (result.data.added + ' stock item(s) imported.'));
      await load();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Text stock import failed.'); }
    finally { setBusy(false); }
  };
  const importCsv = async () => {
    const rows = csv.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const hasHeader=Boolean(rows[0]?.toLowerCase().includes('productid'));
    const firstParts=(rows[0]||'').split(',');
    const structured=hasHeader||(/^\d+$/.test(firstParts[0]||'')&&firstParts.length>1);
    const dataRows=hasHeader?rows.slice(1):rows;
    const items = dataRows.map(line => {
      if(!structured)return {productId:Number(productId),account:line.replace(/^"|"$/g,''),password:'',notes:''};
      const [pid, login, pass, ...rest] = line.split(',');
      return { productId: Number(pid), account: login?.trim().replace(/^"|"$/g,''), password: pass?.trim().replace(/^"|"$/g,''), notes: rest.join(',').trim() };
    });
    if (!items.length || items.length > 100) { setMessage('CSV upload must contain 1–100 account rows.'); return; }
    setBusy(true);
    try {
      const result = await api.post('/api/admin/inventory', { items });
      setCsv(''); setMessage(result.data.message || (result.data.added + ' account(s) imported successfully.')); await load();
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
    try { const result = await api.post('/api/account-ai-support', { question: supportQuestion.trim() }); setSupportAnswer(result.data.answer ?? 'No answer returned.'); }
    catch (e) { setSupportAnswer(e instanceof Error ? e.message : 'Customer support unavailable.'); }
    finally { setAiBusy(false); }
  };
  const sendHumanSupportMessage = async () => {
    if (supportDraft.trim().length < 3) { setMessage('Write a message of at least 3 characters.'); return; }
    setBusy(true);
    try { await api.post('/api/support-tickets', { message: supportDraft.trim() }); setSupportDraft(''); const result = await api.get('/api/support-tickets'); setSupportTickets(result.data.tickets ?? []); setMessage('Your message has been sent to the LogifyX support team.'); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Your support message could not be sent.'); }
    finally { setBusy(false); }
  };
  const replyToSupportTicket = async (ticketId: string) => {
    if (adminReply.trim().length < 2) { setMessage('Write a reply before sending.'); return; }
    setBusy(true);
    try { await api.post('/api/admin-support-ticket-reply?ticketId=' + encodeURIComponent(ticketId), { message: adminReply.trim() }); setAdminReply(''); const result = await api.get('/api/admin-support-tickets'); setAdminSupportTickets(result.data.tickets ?? []); setMessage('Your reply has been sent to the customer.'); }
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
  };
  useEffect(() => { if (admin && (tab === 'banners' || tab === 'dashboard')) api.get('/api/admin/banners').then(({data}) => setBanners(data.banners ?? [])).catch(e => setMessage(e instanceof Error ? e.message : 'Could not load banners.')); }, [admin, tab]);
  useEffect(() => { if (admin && tab === 'catalogueAppearance') api.get('/api/admin/catalogue-appearance').then(({data}) => { if (data?.settings) setCatalogueAppearance(current => ({...current, ...data.settings})); }).catch(e => setMessage(e instanceof Error ? e.message : 'Could not load catalogue appearance.')); }, [admin, tab]);
  const saveCatalogueAppearance = async () => { setCatalogueAppearanceBusy(true); setMessage(''); try { await api.post('/api/admin/catalogue-appearance', {settings: catalogueAppearance}); setMessage('Catalogue settings saved. The storefront will use these settings.'); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save catalogue appearance.'); } finally { setCatalogueAppearanceBusy(false); } };
  const uploadBannerImage = async (selectedFile?: File) => {
    if (!selectedFile) return;
    if (!selectedFile.type.startsWith('image/') || selectedFile.size > 5 * 1024 * 1024) { setBannerUploadError('Choose an image under 5 MB.'); return; }
    setBannerImageBusy(true); setBannerUploadError(''); setBannerImagePreview('');
    try {
      let file = selectedFile;
      if (!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type.toLowerCase())) {
        const bitmap = await createImageBitmap(file);
        const canvas = document.createElement('canvas');
        const scale = Math.min(1,2400/Math.max(bitmap.width,bitmap.height));
        canvas.width=Math.max(1,Math.round(bitmap.width*scale)); canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        const context=canvas.getContext('2d');
        if(!context) throw new Error('Could not prepare this picture.');
        context.drawImage(bitmap,0,0,canvas.width,canvas.height); bitmap.close();
        const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Could not convert this photo.')),'image/jpeg',.88));
        file=new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'});
      }
      const bytes=new Uint8Array(await file.arrayBuffer());
      let binary=''; for(let offset=0;offset<bytes.length;offset+=0x8000) binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));
      const result=await api.post('/api/admin/product-image',{fileName:file.name,contentType:file.type,base64:btoa(binary)});
      const imageUrl=String(result.data.imageUrl||'');
      if(!/^https:\/\//i.test(imageUrl)) throw new Error('The image upload did not return a valid public image link.');
      const probe=new Image();
      await new Promise<void>((resolve,reject)=>{probe.onload=()=>resolve();probe.onerror=()=>reject(new Error('Picture uploaded, but preview access failed.'));probe.src=imageUrl;});
      setBannerDraft(current=>({...current,imageUrl})); setBannerImagePreview(imageUrl);
    } catch(error) { setBannerUploadError(error instanceof Error?error.message:'Banner image upload failed.'); }
    finally { setBannerImageBusy(false); }
  };
  const normalizeBannerImageUrl = (value: string) => {
    const input = value.trim();
    const driveId = input.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([a-zA-Z0-9_-]+)/)?.[1];
    return driveId ? 'https://drive.google.com/uc?export=view&id=' + encodeURIComponent(driveId) : input;
  };
  const saveBanner = async () => {
    const imageUrl=normalizeBannerImageUrl(bannerDraft.imageUrl), destinationUrl=bannerDraft.destinationUrl.trim();
    if(!/^https:\/\//i.test(imageUrl)){setBannerUploadError('Upload a picture first.');return;}
    if(!/^https:\/\//i.test(destinationUrl)){setBannerUploadError('The click link must start with https://');return;}
    if(bannerSaveBusy||bannerImageBusy)return;
    setBannerSaveBusy(true);setBannerUploadError('');
    try {
      await api.post('/api/admin/banners',{...bannerDraft,title:'',alt:'Homepage banner',imageUrl,destinationUrl,destination_links:[destinationUrl],description:'',buttonText:'',active:true,order:banners.length});
      const result=await api.get('/api/admin/banners');setBanners(result.data.banners??[]);
      setBannerDraft({id:'',title:'',description:'',imageUrl:'',alt:'',buttonText:'',destinationUrl:'https://www.logifyx.xyz/',active:true,order:(result.data.banners??[]).length});
      setBannerImagePreview('');setMessage('Homepage banner saved successfully.');
    } catch(error){setBannerUploadError(error instanceof Error?error.message:'Banner could not be saved.');}
    finally{setBannerSaveBusy(false);}
  };
  const deleteBanner = async (id:string) => { if(bannerSaveBusy||bannerImageBusy||!window.confirm('Delete this advertisement banner?')) return; setBannerSaveBusy(true); try { await api.post('/api/admin/banners',{action:'delete',id}); setBanners(current=>current.filter(item=>item.id!==id)); setMessage('Banner deleted.'); } catch(e){setMessage(e instanceof Error?e.message:'Banner could not be deleted.');} finally{setBannerSaveBusy(false);} };
  const loadSalesInsights = async () => {
    setAiBusy(true); setSalesInsights('');
    try { const result = await api.post('/api/admin/ai/sales-insights', {}); setSalesInsights(result.data.insights ?? 'No insights were returned.'); }
    catch (e) { setSalesInsights(e instanceof Error ? e.message : 'Sales insights are temporarily unavailable.'); }
    finally { setAiBusy(false); }
  };
  const uploadProductImage = async (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) { setMessage('Choose a JPG, PNG, WEBP or GIF image under 5 MB.'); return; }
    setImageBusy(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1] ?? ''); reader.onerror = () => reject(new Error('Could not read image.')); reader.readAsDataURL(file); });
      const result = await api.post('/api/admin/product-image', { fileName: file.name, contentType: file.type, base64 });
      setEditProduct(p => ({ ...p, imageUrl: result.data.imageUrl })); setMessage('Image uploaded. Save the product to publish it.');
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Image upload failed.'); }
    finally { setImageBusy(false); }
  };
  const uploadDigitalFile = async (file?: File) => {
    if (!file) return;
    const allowed = ['application/pdf','application/zip','application/x-zip-compressed','application/octet-stream','text/plain','application/epub+zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation'];
    if (!allowed.includes(file.type) || file.size > 10 * 1024 * 1024) { setMessage('Choose a PDF, ZIP, TXT, EPUB or Office document up to 10 MB.'); return; }
    setFileBusy(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1] ?? ''); reader.onerror = () => reject(new Error('Could not read file.')); reader.readAsDataURL(file); });
      const result = await api.post('/api/admin/digital-file', { fileName: file.name, contentType: file.type, base64 });
      setDigitalFilePath(result.data.path); setDigitalFileName(result.data.fileName); setMessage('Digital file uploaded. Save the product to attach it to the listing.');
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Digital file upload failed.'); }
    finally { setFileBusy(false); }
  };
  const downloadPurchasedFile = async (reference: string, productId: number, itemId?: string, fileName?: string) => {
    try { const key = itemId || String(productId); const blob = await api.download(`/api/account/download/${encodeURIComponent(reference)}/${encodeURIComponent(key)}`); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = fileName || ('logifyx-'+reference+'-'+productId); document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 60000); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Download could not be started.'); }
  };
  const saveProduct = async () => {
    if (!editProduct.name.trim() || !editProduct.category.trim() || !Number.isFinite(Number(editProduct.price)) || Number(editProduct.price) < 0 || (editProduct.published && Number(editProduct.price) <= 0)) { setMessage('Enter a product name and category. Set a price before publishing; hidden drafts may remain at ₦0.'); return; }
    setBusy(true);
    try {
      const productId = editProduct.id === 'new' ? Math.max(13, ...managedProducts.map(p => Number(p.id) || 0)) + 1 : Number(editProduct.id);
      await api.post('/api/admin/products', { ...editProduct, id: productId, price: Number(editProduct.price), oldPrice: Number(editProduct.oldPrice) || 0, digitalFilePath, digitalFileName });
      const refreshed = await api.get('/api/admin/products'); setManagedProducts(refreshed.data.products ?? []);
      setMessage('Product saved. Its listing is now stored with a unique product ID.');
      setEditProduct({ id: 'new', name: '', category: 'Business', price: '', description: '', imageUrl: '', oldPrice: '', badge: '', tag: 'DIGITAL PRODUCT', duration:'', warranty:'', published: true, featured: false }); setDigitalFilePath(''); setDigitalFileName('');
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save product.'); }
    finally { setBusy(false); }
  };
  const readFile = async (file?: File) => {
    if (!file) return;
    setCsv(await file.text());
  };

  const sendResendTest = async () => {
    setResendBusy(true);
    setResendTestStatus(null);
    try {
      const result = await api.post('/api/admin/resend-test', {});
      setResendTestStatus(result.data ?? { error: 'No test result returned.' });
    } catch (error: any) {
      setResendTestStatus(error?.data ?? { error: error instanceof Error ? error.message : 'Resend test could not be completed.', status: error?.status, code: error?.code, path: error?.path });
    } finally {
      setResendBusy(false);
    }
  };

  const chooseEmailTemplate = (key:string) => {
    setEmailTemplate(key);
    const selected = emailTemplates[key];
    if(selected){setEmailSubject(selected.subject);setEmailBody(selected.body);}
  };
  const toggleEmailRecipient = (id:string) => setEmailSelectedRecipients(current => current.includes(id) ? current.filter(value=>value!==id) : [...current,id]);
  const selectedEmailOrder = adminOrders.find((order:any) => String(order.id) === emailOrderId);
  const orderTemplateKeys = ['order_received','payment_confirmed','order_processing','order_cancelled','order_delivered','wallet_debit','refund_processed'];
  const sendCustomerEmails = async () => {
    if(!emailSelectedRecipients.length){setEmailSendResult({error:'Select at least one customer.'});return;}
    if(!emailSubject.trim() || !emailBody.trim()){setEmailSendResult({error:'Enter an email subject and message.'});return;}
    if(orderTemplateKeys.includes(emailTemplate) && (!selectedEmailOrder || emailSelectedRecipients.length!==1 || selectedEmailOrder.email.toLowerCase() !== appwriteUsers.find((item:any)=>item.id===emailSelectedRecipients[0])?.email?.toLowerCase())){setEmailSendResult({error:'For an order-related email, select exactly one customer and one of that customer’s orders.'});return;}
    const confirmed = window.confirm(`Send “${emailSubject.trim()}” to ${emailSelectedRecipients.length} selected customer(s)? This will send real emails.`);
    if(!confirmed)return;
    setEmailSendBusy(true);setEmailSendResult(null);
    try{
      const orderDetails = selectedEmailOrder ? { id:selectedEmailOrder.id, email:selectedEmailOrder.email, items:selectedEmailOrder.items, amount:selectedEmailOrder.amount, status:selectedEmailOrder.status, createdAt:selectedEmailOrder.createdAt } : null;
      const result=await api.post('/api/admin/email-send',{recipientIds:emailSelectedRecipients,template:emailTemplate,subject:emailSubject.trim(),body:emailBody.trim(),orderDetails});
      setEmailSendResult(result.data||{error:'No send result returned.'});
    }catch(error:any){setEmailSendResult(error?.data||{error:error instanceof Error?error.message:'Email sending failed.',status:error?.status,code:error?.code,path:error?.path});}
    finally{setEmailSendBusy(false);}
  };

  const checkResendStatus = async () => {
    setResendBusy(true);
    setResendStatus(null);
    try {
      const result = await api.get('/api/admin/resend-status');
      setResendStatus(result.data ?? { error: 'No verification result returned.' });
    } catch (error) {
      setResendStatus({ error: error instanceof Error ? error.message : 'Resend verification could not be completed.' });
    } finally {
      setResendBusy(false);
    }
  };


  const adminRevenueTotalKobo = revenueOrders.filter((order:any) => order.countsInRevenue).reduce((sum:number, order:any) => sum + Number(order.sellingPriceKobo || 0), 0);
  const adminWalletTransferTotalKobo = bankTopups.reduce((sum:number, item:any) => sum + Number(item.amountKobo || 0), 0);
  const adminMonthlyRevenue = Array.from({ length: 12 }, (_, month) => {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth() - (11 - month), 1);
    const total = revenueOrders.filter((order:any) => {
      if (!order.countsInRevenue || !order.createdAt) return false;
      const created = new Date(order.createdAt);
      return created.getFullYear() === date.getFullYear() && created.getMonth() === date.getMonth();
    }).reduce((sum:number, order:any) => sum + Number(order.sellingPriceKobo || 0), 0);
    return { label: date.toLocaleDateString('en', { month: 'short' }), total };
  });
  const adminChartMax = Math.max(1, ...adminMonthlyRevenue.map(item => item.total));
  const adminChartPoints = adminMonthlyRevenue.map((item, index) => ({
    x: 20 + index * 68,
    y: 210 - (item.total / adminChartMax) * 175,
  }));
  const adminChartLine = adminChartPoints.map(point => `${point.x},${point.y}`).join(' ');
  const adminChartArea = `20,210 ${adminChartLine} 768,210`;
  const adminRecentActivity = [
    ...appwriteUsers.map((item:any) => ({ key:`user-${item.id}`, initials:(item.name || item.email || 'US').slice(0,2).toUpperCase(), title:'New user registration', detail:`${item.email || item.name || 'New customer'} joined LogifyX`, date:item.registration, status:'New', tone:'green' })),
    ...adminOrders.map((item:any) => ({ key:`order-${item.id}`, initials:'OP', title:'OPay order', detail:`Order #${String(item.id).slice(-8)} · ${naira(Number(item.amount || 0))}`, date:item.createdAt, status:String(item.status || 'Received').replaceAll('_',' '), tone:'blue' })),
    ...bankTopups.map((item:any) => ({ key:`transfer-${item.id}`, initials:'WT', title:'Wallet transfer request', detail:`${item.email || 'Customer'} · ${naira(Number(item.amountKobo || 0))}`, date:item.createdAt, status:String(item.status || 'Pending'), tone:'gold' })),
    ...banners.map((item:any) => ({ key:`banner-${item.id}`, initials:'BN', title:'Advertisement banner', detail:`${item.title || 'Homepage banner'} · ${item.active ? 'Active' : 'Inactive'}`, date:null, status:item.active ? 'Active' : 'Inactive', tone:'purple' })),
  ].sort((a:any,b:any) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()).slice(0,5);
  const adminOpenTickets = adminSupportTickets.filter((ticket:any) => !['closed','resolved'].includes(String(ticket.status || '').toLowerCase())).length;
  if (!adminAccessChecked) return <div style={{ ...styles.shell, display: 'grid', placeItems: 'center', padding: 24 }} role="status" aria-live="polite">Loading your secure LogifyX dashboard…</div>;

  return <div style={styles.shell} className={`lx-customer-dashboard${admin ? " lx-admin-dashboard" : ""}${admin && !adminSidebarOpen ? " lx-admin-sidebar-collapsed" : ""}${admin && adminSidebarOpen ? " lx-admin-sidebar-open" : ""}`}>
    <header className={`lx-customer-topbar${admin ? " lx-admin-topbar" : ""}`} style={{ background: "#0A1628", backgroundColor: "#0A1628", color: "#FFFFFF", borderBottom: "1px solid #243B59" }}>
      {admin && <button type="button" className="lx-admin-sidebar-toggle lx-admin-header-menu" onClick={() => setAdminSidebarOpen(open => !open)} aria-label={adminSidebarOpen ? "Hide navigation menu" : "Show navigation menu"} title={adminSidebarOpen ? "Hide navigation menu" : "Show navigation menu"}><Menu size={19} /><span>Menu</span></button>}
      <button className="lx-mobile-brand" onClick={() => navigateToTab('dashboard')} aria-label="LogifyX dashboard"><img src="/logifyx-official.png" alt="LogifyX" style={{ width: 154, height: 50, objectFit: "contain", display: "block" }} /></button>
      {admin&&<div className="lx-admin-header-title"><b>LogifyX Admin</b><span>{tab==='dashboard'?'Dashboard':tab==='catalogueAppearance'?'Catalogue Manager':tab==='storefront'?'Products':tab==='admin'?'Stock / Files':tab==='payments'?'Orders':tab==='users'?'Customers':tab==='promos'?'Promo Codes':tab==='logsPrice'?'Settings':tab==='siteEditor'?'Site Editor':'Management Centre'}</span></div>}
      <div className="lx-customer-top-actions">{admin && <a className="lx-admin-view-storefront" href="/">View Storefront</a>}<span className="lx-customer-email"><button type="button" className="lx-customer-avatar" onClick={() => navigateToTab('profile')} aria-label="Open profile">{profileAvatarUrl ? <img src={profileAvatarUrl} alt="Profile" /> : <span>{(user.name || user.email || 'C').trim().split(/\\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()).join('')}</span>}</button>{user.email ?? user.name ?? 'Customer account'}</span><button onClick={async () => { try { await signOut(); onClose(); window.location.reload(); } catch { setMessage('Sign out could not be completed. Please try again.'); } }}>Log out <ArrowLeft size={15} /></button></div>
    </header>
    <div className="lx-customer-dashboard-layout">
      {!admin && <aside className="lx-customer-sidebar">
        <div className="lx-sidebar-brand"><img src="/logifyx-official.png" alt="LogifyX" style={{ width: 190, maxWidth: "100%", height: 62, objectFit: "contain", display: "block" }} /></div>
        <button className="lx-back-market" onClick={onClose}><ArrowLeft size={15}/> Back to marketplace</button>
        <nav>
          <button className={tab === 'dashboard' ? 'active' : ''} onClick={() => navigateToTab('dashboard')}><Home/> Dashboard</button>
          <button className={tab === 'wallet' ? 'active' : ''} onClick={() => navigateToTab('wallet')}><Wallet/> Wallet</button>
          <button className={tab === 'orders' ? 'active' : ''} onClick={() => navigateToTab('orders')}><History/> Order History</button>
          <button className={tab === 'products' ? 'active' : ''} onClick={() => navigateToTab('products')}><Package/> My Products</button>
          <button className={tab === 'assistant' ? 'active' : ''} onClick={() => navigateToTab('assistant')}><Bot/> Product Assistant</button>
          <button className={tab === 'support' ? 'active' : ''} onClick={() => navigateToTab('support')}><Headphones/> Customer Support</button><button className={tab === 'profile' ? 'active' : ''} onClick={() => navigateToTab('profile')}><span>👤</span> My Profile</button>
        </nav>
        <div className="lx-shop-safe"><div>🛡️</div><b>Shop Safe.<br/>Shop Smart.</b><p>Your security is<br/>our priority.</p></div>
      </aside>}
      <main className="lx-dashboard-main">
      <div style={{display:'flex',alignItems:'center',gap:10,margin:'0 0 14px'}}>
        <button type="button" onClick={goBackToPreviousTab} aria-label="Go back to previous dashboard tab" title="Go back" style={{display:'inline-flex',alignItems:'center',gap:8,border:'1px solid #d9e0e8',borderRadius:9,padding:'9px 14px',background:'#fff',color:'#0A1931',fontWeight:700,cursor:'pointer'}}><ArrowLeft size={17}/> Back</button>
        {tab !== 'dashboard' && <button type="button" onClick={()=>{tabHistoryRef.current=[];setTab('dashboard');}} style={{border:0,background:'transparent',color:'#64748b',fontWeight:600,cursor:'pointer'}}>Main dashboard</button>}
      </div>
      {admin ? <div className="lx-dashboard-welcome"><div><div className="lx-dashboard-kicker">ADMINISTRATOR WORKSPACE</div><h1>Welcome to your workspace.</h1><p>Manage orders, verify payments, maintain product listings and support customers from one organised control centre.</p></div><div className="lx-profile-chip"><span className="lx-profile-avatar">{(user.name || user.email || 'C').slice(0,1).toUpperCase()}</span><span><b>{user.name || 'LogifyX Admin'}</b><small>{user.email || 'Administrator'}</small></span><ShieldCheck size={19} /></div></div> : <section className="lx-customer-welcome"><div className="lx-customer-greeting"><div className="lx-dashboard-kicker">WELCOME BACK,</div><h1>{user.name || profileName || 'Customer'}</h1><p className="lx-customer-welcome-email">{user.email || 'Your LogifyX account'}</p><p>Here's what's happening in your account today.</p></div><div className="lx-welcome-wallet"><div className="lx-wallet-head"><small><Wallet size={15}/> AVAILABLE BALANCE</small><span className="lx-wallet-pill">WALLET</span><button onClick={() => setShowBalance(v => !v)} aria-label="Show or hide wallet balance">{showBalance ? <Eye/> : <EyeOff/>}</button></div><strong>{showBalance ? naira(walletBalance) : '₦ ••••••'}</strong><div className="lx-wallet-updated">Updated just now <i/></div><div className="lx-wallet-actions"><button onClick={() => navigateToTab('wallet')}>＋ Fund Wallet</button><button onClick={() => navigateToTab('wallet')}><History size={16}/> History</button></div><Wallet className="lx-wallet-watermark" size={58}/></div></section>}
      {!admin && tab === 'dashboard' && <>{personalPromo && <section style={{...styles.card,border:'2px solid #b58d47',background:'#fffaf0',marginBottom:16}}><span className="lx-dashboard-kicker" style={{display:'block',fontWeight:800,color:'#735018',letterSpacing:1}}>YOUR PERSONAL FIRST-DEPOSIT CODE</span><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:14,flexWrap:'wrap',marginTop:10}}><div style={{minWidth:0,flex:'1 1 220px'}}><div aria-label={`Your promo code ${personalPromo.code}`} style={{display:'inline-block',maxWidth:'100%',boxSizing:'border-box',padding:'13px 16px',borderRadius:10,background:'#102746',color:'#fff',fontFamily:'ui-monospace,SFMono-Regular,Menlo,monospace',fontSize:'clamp(22px,5vw,30px)',fontWeight:900,letterSpacing:'0.14em',lineHeight:1.35,overflowWrap:'anywhere',wordBreak:'break-word',textShadow:'none'}}>{personalPromo.code}</div><p style={{margin:'12px 0 0',color:'#344054',lineHeight:1.55}}>Earn <b>{naira(personalPromo.rewardKobo)}</b> bonus on your first eligible deposit of at least <b>{naira(personalPromo.minimumDepositKobo)}</b>. Bonus is for LogifyX purchases only.</p></div><button type="button" style={{...styles.button,background:'#b58d47',color:'#102746',whiteSpace:'nowrap'}} onClick={async()=>{try{await navigator.clipboard.writeText(personalPromo.code);setMessage('Personal promo code copied.');}catch{setMessage('Select and copy the code displayed above.');}}}><Copy size={15}/> Copy code</button></div></section>}<section className="lx-customer-stats lx-customer-stats-v2">
        <article><span><ShoppingBag size={21}/></span><div><small>TOTAL ORDERS</small><b>{orders.length.toLocaleString('en-NG')}</b></div></article>
        <article><span><Check size={21}/></span><div><small>DELIVERED PRODUCTS</small><b>{orders.reduce((total,order)=>total+(order.deliveredAccounts?.length||0)+(order.deliveredFiles?.length||0),0).toLocaleString('en-NG')}</b></div></article>
      </section><section className="lx-customer-account-overview"><div className="lx-customer-overview-heading"><h2>ACCOUNT OVERVIEW</h2><button type="button" onClick={()=>navigateToTab('profile')}>View All <span>›</span></button></div><nav aria-label="Account overview"><button className="active" type="button" onClick={()=>navigateToTab('wallet')}><Wallet size={17}/> Wallet</button><button type="button" onClick={()=>navigateToTab('orders')}><History size={17}/> Order history</button><button type="button" onClick={()=>navigateToTab('products')}><Package size={17}/> My products</button></nav></section></>}
      {admin && adminSidebarOpen && <button type="button" className="lx-admin-sidebar-backdrop" aria-label="Close admin navigation" onClick={()=>setAdminSidebarOpen(false)} />}
      {admin && <aside className={`lx-admin-shell ${adminSidebarOpen?'is-open':'is-closed'}`}>
        <div className="lx-admin-brand"><img className="lx-admin-brand-mark" src="/logifyx-official.png" alt="LogifyX" /><span><b>Admin</b><small>Control Panel</small></span></div>
        <div className="lx-admin-nav-label">ADMIN CONTROL CENTRE</div>
        {[
          ['__label__','','OVERVIEW'],['dashboard','▦','Dashboard'],
          ['__label__','','CUSTOMERS & COMMUNICATION'],['users','♧','Customers'],['supportInbox','☏','Support'],['emailCentre','✉','Email Centre'],
          ['__label__','','MARKETPLACE'],['storefront','▤','Products'],['catalogueAppearance','▦','Catalogue Manager'],['siteEditor','✎','Site Editor'],['admin','◇','Stock / Files'],['banners','▧','Advertisement Banners'],['marketing','✧','Marketing Assistant'],
          ['__label__','','SUPPLIER OPERATIONS'],['providerWallet','₦','Provider Wallet'],['sms','▤','SMS Panel Control'],['smm','⌘','SMM Panel Control'],['logs','▤','Logs Control'],
          ['__label__','','PAYMENTS & FINANCE'],['payments','▣','Orders'],['promos','％','Promo Codes'],['esimPayments','▣','eSIM Payment Verification'],['walletReviews','⇄','Wallet Transfers'],['revenue','▥','Revenue'],['finance','▤','Finance and Treasury'],['sales','▥','Stock Forecast'],
          ['__label__','','CONFIGURATION'],['logsPrice','◇','Settings']
        ].map(([key,icon,title])=>key==='__label__' ? <div key={title} className="lx-admin-nav-group-label">{title}</div> : <button key={key} className={tab===key?'active':''} onClick={()=>{navigateToTab(key as typeof tab);if(typeof window!=='undefined'&&window.matchMedia('(max-width: 760px)').matches)setAdminSidebarOpen(false);}}><span>{icon}</span>{title}</button>)}
        <div className="lx-admin-sidebar-bottom">
          <button className="lx-admin-logout" onClick={async()=>{try{await signOut();onClose();window.location.reload()}catch{setMessage('Sign out could not be completed.')}}}>⇥ Log out</button>
          <div className="lx-admin-profile"><span className="lx-admin-profile-avatar">AD</span><span><b>Super Admin</b><small>deprinxz1@gmail.com</small></span></div>
        </div>
      </aside>}
      <div className={admin ? "lx-admin-content" : ""}>
      {admin && tab === 'dashboard' && <section className="lx-admin-panel" style={{marginBottom:18}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}><div><h2 style={{margin:0}}>Refund requests</h2><p style={{margin:'5px 0 0',color:'#64748b'}}>Review requests submitted against cancelled or failed orders.</p></div><button type="button" style={styles.button} onClick={()=>void load()}>Refresh</button></div>
        {adminOrders.filter(order=>order.refundRequest).length===0 ? <p style={{color:'#64748b',marginTop:14}}>No customer refund requests are currently recorded.</p> : adminOrders.filter(order=>order.refundRequest).map(order=>{const request=order.refundRequest||{};const reviewed=request.status!=='submitted';return <article key={order.id} style={{border:'1px solid #e5eaf0',borderRadius:12,padding:14,marginTop:12}}>
          <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}><b>Order {order.id} · {order.items?.map(item=>item.name).join(', ')||'Marketplace order'}</b><strong>{naira(order.amount)}</strong></div>
          <small style={{display:'block',color:'#64748b',marginTop:5}}>Customer: {request.customerEmail||order.email||'Email unavailable'} · Submitted: {request.requestedAt?new Date(request.requestedAt).toLocaleString():'Date unavailable'}</small>
          <p style={{margin:'10px 0',whiteSpace:'pre-wrap'}}>{request.reason||'No reason supplied.'}</p>
          <div style={{fontSize:12,fontWeight:800,color:request.status==='rejected'?'#a33b32':request.status==='approved_pending_payout'?'#16734a':'#9a7428'}}>STATUS: {String(request.status||'submitted').replaceAll('_',' ').toUpperCase()}</div>
          {!reviewed && <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:12}}>
            <button type="button" disabled={busy} style={{...styles.button,background:'#16734a'}} onClick={async()=>{if(!window.confirm('Approve this refund request for payout review? This will NOT credit the customer wallet.'))return;setBusy(true);try{const result=await api.post('/api/admin/orders/'+encodeURIComponent(order.id)+'/refund-approve',{});setMessage(result.data?.message||'Refund request approved for payout review.');await load();}catch(error){setMessage(error instanceof Error?error.message:'Could not approve refund request.');}finally{setBusy(false);}}}>Approve request</button>
            <button type="button" disabled={busy} style={{...styles.button,background:'#a33b32'}} onClick={async()=>{if(!window.confirm('Reject this refund request?'))return;setBusy(true);try{const result=await api.post('/api/admin/orders/'+encodeURIComponent(order.id)+'/refund-reject',{});setMessage(result.data?.message||'Refund request rejected.');await load();}catch(error){setMessage(error instanceof Error?error.message:'Could not reject refund request.');}finally{setBusy(false);}}}>Reject request</button>
          </div>}
          {request.status==='approved_pending_payout' && <div style={{marginTop:12}}><small style={{display:'block',marginBottom:9,color:'#9a7428'}}>Approved — wallet payout has not been processed.</small><button type="button" disabled={busy} style={{...styles.button,background:'#173b63'}} onClick={async()=>{if(!window.confirm('Credit '+naira(order.amount)+' to this customer’s LogifyX wallet and send the refund confirmation email? This action can only be processed once.'))return;setBusy(true);try{const result=await api.post('/api/admin/orders/'+encodeURIComponent(order.id)+'/refund-payout',{});setMessage(result.data?.emailStatus==='accepted'?'Refund credited. Resend accepted the customer email.': 'Refund credited to the customer wallet. Email status: '+String(result.data?.emailStatus||'unknown')+'.');await load();}catch(error){setMessage(error instanceof Error?error.message:'Could not process refund payout.');}finally{setBusy(false);}}}>Process wallet refund</button></div>}
        </article>})}
      </section>}
      {admin && tab === 'dashboard' && <section className="lx-admin-home">
        <header className="lx-admin-overview-header">
          <div className="lx-admin-heading-copy"><h1>Dashboard</h1><p>Welcome back, here's what's happening across your platform today.</p></div>
          <div className="lx-admin-overview-actions">
            <label className="lx-admin-search"><Search size={17}/><input aria-label="Search dashboard" placeholder="Search..." /></label>
            <button type="button" className="lx-admin-notification" aria-label="Notifications">♧<i/></button>
            <span className="lx-admin-today">▦ {new Date().toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'})}</span>
            <button type="button" className="lx-admin-export" onClick={() => { const rows=[['Order','Customer','Amount','Status','Created'],...adminOrders.map((order:any)=>[order.id,order.email,order.amount,order.status,order.createdAt])]; const csv=rows.map(row=>row.map(value=>'"'+String(value??'').replaceAll('"','""')+'"').join(',')).join('\\n'); const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})); const link=document.createElement('a');link.href=url;link.download='logifyx-admin-report.csv';link.click();URL.revokeObjectURL(url); }}><span>⇩</span> Export Report</button>
            <button type="button" className="lx-admin-quick-action" onClick={() => navigateToTab('storefront')}><span>＋</span> Quick Action</button>
          </div>
        </header>
        <div className="lx-admin-metric-grid">
          <article><span className="lx-admin-metric-icon users">♧</span><small>Total Users</small><strong>{appwriteUsers.length.toLocaleString('en-NG')}</strong><em className="lx-admin-growth">↑ Live account count</em></article>
          <article><span className="lx-admin-metric-icon revenue">▱</span><small>Total Revenue</small><strong>{naira(adminRevenueTotalKobo)}</strong><em className="lx-admin-growth">↑ Recorded qualifying sales</em></article>
          <article><span className="lx-admin-metric-icon orders">▤</span><small>OPay Orders</small><strong>{adminOrders.length.toLocaleString('en-NG')}</strong><em className="lx-admin-growth">↑ Recorded customer orders</em></article>
          <article><span className="lx-admin-metric-icon transfers">⇄</span><small>Wallet Transfers</small><strong>{naira(adminWalletTransferTotalKobo)}</strong><em className="lx-admin-growth">↑ Submitted transfer requests</em></article>
        </div>
        <div className="lx-admin-overview-grid">
          <section className="lx-admin-overview-card lx-admin-revenue-card">
            <div className="lx-admin-overview-card-head"><div><h2>Revenue Overview</h2><p>Revenue performance over the last 12 months</p></div><div className="lx-admin-chart-controls"><button className="active" type="button">12 Months</button><span>versus</span><button type="button" onClick={() => void loadRevenue()}>30 Days</button></div></div>
            <div className="lx-admin-chart-wrap">
              <div className="lx-admin-chart-y"><span>₦{(adminChartMax/100000000).toFixed(1)}M</span><span>₦{(adminChartMax/150000000).toFixed(1)}M</span><span>₦{(adminChartMax/300000000).toFixed(1)}M</span><span>₦0</span></div>
              <svg className="lx-admin-revenue-chart" viewBox="0 0 790 235" role="img" aria-label="Monthly revenue chart">
                <defs><linearGradient id="lxRevenueFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#4F8FE8" stopOpacity=".48"/><stop offset="100%" stopColor="#4F8FE8" stopOpacity=".04"/></linearGradient></defs>
                {[35,93,151,210].map(y=><line key={y} x1="20" x2="768" y1={y} y2={y} stroke="#E8EDF4" strokeDasharray="4 5"/>)}
                <polygon points={adminChartArea} fill="url(#lxRevenueFill)"/>
                <polyline points={adminChartLine} fill="none" stroke="#1558BD" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
                {adminChartPoints.map((point,index)=><circle key={index} cx={point.x} cy={point.y} r="3.5" fill="#1558BD"/>)}
              </svg>
              <div className="lx-admin-chart-months">{adminMonthlyRevenue.map(item=><span key={item.label}>{item.label}</span>)}</div>
            </div>
            <div className="lx-admin-chart-foot"><span>Actual recorded revenue only</span><strong>{naira(adminRevenueTotalKobo)}</strong></div>
          </section>
          <section className="lx-admin-overview-card lx-admin-quick-summary">
            <div className="lx-admin-overview-card-head"><div><h2>Quick Summary</h2><p>Platform activity at a glance</p></div></div>
            <div className="lx-admin-summary-row"><span className="summary-icon blue">▣</span><span>SMS Orders</span><b>{logsReconciliation.length.toLocaleString('en-NG')}</b><i>›</i></div>
            <div className="lx-admin-summary-row"><span className="summary-icon purple">▥</span><span>SMM Orders</span><b>{boostReconciliation.length.toLocaleString('en-NG')}</b><i>›</i></div>
            <div className="lx-admin-summary-row"><span className="summary-icon green">▧</span><span>Active Banners</span><b>{banners.filter(item=>item.active).length.toLocaleString('en-NG')}</b><i>›</i></div>
            <div className="lx-admin-summary-row"><span className="summary-icon gold">◇</span><span>Store Products</span><b>{managedProducts.length.toLocaleString('en-NG')}</b><i>›</i></div>
            <div className="lx-admin-summary-row"><span className="summary-icon red">♧</span><span>Open Tickets</span><b>{adminOpenTickets.toLocaleString('en-NG')}</b><i>›</i></div>
            <button type="button" className="lx-admin-view-all" onClick={()=>navigateToTab('supportInbox')}>View All</button>
          </section>
        </div>
        <div className="lx-admin-overview-grid lx-admin-bottom-grid">
          <section className="lx-admin-overview-card lx-admin-activity-card">
            <div className="lx-admin-overview-card-head"><div><h2>Recent Activity</h2><p>Latest actions recorded across LogifyX</p></div><button type="button" onClick={()=>navigateToTab('payments')}>View All</button></div>
            {adminRecentActivity.length ? adminRecentActivity.map((item:any)=><div className="lx-admin-activity-row" key={item.key}><span className={'activity-avatar '+item.tone}>{item.initials}</span><div><b>{item.title}</b><small>{item.detail}</small></div><time>{item.date ? new Date(item.date).toLocaleString('en-NG',{hour:'numeric',minute:'2-digit',day:'numeric',month:'short'}) : 'Recorded'}</time><strong className={'activity-status '+item.tone}>{item.status}</strong></div>) : <p className="lx-admin-no-data">No recent activity is available yet.</p>}
          </section>
          <section className="lx-admin-overview-card lx-admin-system-card">
            <div className="lx-admin-overview-card-head"><div><h2>System Status</h2><p>Service connectivity snapshot</p></div><span className="lx-admin-status-pill">● Data loaded</span></div>
            <div className="lx-admin-status-row"><span>✓</span><b>Appwrite account data</b><strong>Loaded</strong></div>
            <div className="lx-admin-status-row"><span>✓</span><b>Orders service</b><strong>Loaded</strong></div>
            <div className="lx-admin-status-row"><span>✓</span><b>Wallet records</b><strong>Loaded</strong></div>
            <div className="lx-admin-status-row"><span>✓</span><b>Product catalogue</b><strong>Loaded</strong></div>
            <div className="lx-admin-status-note">Last synced: {new Date().toLocaleTimeString('en-NG',{hour:'numeric',minute:'2-digit'})} · Current session</div>
          </section>
        </div>
      </section>}
      {!admin && tab === 'dashboard' && <>
        <h2 className="lx-customer-section-title">Quick Links</h2>
        <div className="lx-customer-quick-grid">
          {[
            {icon:<Phone size={21}/>,title:'Buy Numbers',desc:'Get virtual numbers',dest:'buy-numbers'},
            {icon:<ChartNoAxesCombined size={21}/>,title:'Boost Socials',desc:'Followers, likes & more',dest:'boost-socials'},
            {icon:<ShoppingBag size={21}/>,title:'Social Logs',desc:'Social media services',dest:'social-logs'},
            {icon:<Wallet size={21}/>,title:'Fund Wallet',desc:'Add funds',dest:'wallet'},
            {icon:<Smartphone size={21}/>,title:'Number History',desc:'Your number activity',dest:'number-history'},
            {icon:<Clipboard size={21}/>,title:'Order History',desc:'Your orders',dest:'orders'},
            {icon:<KeyRound size={21}/>,title:'Account History',desc:'Account activity',dest:'account-history'},
            {icon:<Star size={21}/>,title:'Telegram Stars',desc:'Telegram services',dest:'telegram-stars'}
          ].map(({icon,title,desc,dest}) => <button key={title} onClick={() => {
            if (dest === 'wallet' || dest === 'account-history') navigateToTab('wallet');
            else if (dest === 'orders') navigateToTab('orders');
            else if (dest === 'number-history') { navigateToTab('orders'); setMessage('Your number activity is included with your order history.'); }
            else if (dest === 'support') navigateToTab('support');
            else if (dest === 'products') navigateToTab('products');
            else if (onOpenService) onOpenService(title);
          }}><span>{icon}</span><div><b>{title}</b><small>{desc}</small></div><i>›</i></button>)}
        </div>
        <section className="lx-boost-promo" aria-label="Boost Socials promotion">
          <div className="lx-boost-promo-facebook"><span>f</span></div>
          <div className="lx-boost-promo-copy"><b>Boost Socials</b><small>Facebook Page Followers</small><button type="button" onClick={()=>onOpenService?.('Boost Socials')}>Boost Now <span>›</span></button></div>
          <div className="lx-boost-promo-chart" aria-hidden="true"><ChartNoAxesCombined size={76}/><i/><i/><i/></div>
        </section>
        <section className="lx-customer-recent">
          <div className="lx-customer-recent-head"><div><span className="lx-dashboard-kicker">YOUR ACCOUNT</span><h2>Recent orders</h2><p>A quick look at your latest marketplace activity.</p></div><button type="button" onClick={() => navigateToTab('orders')}>View all orders <ArrowLeft size={15}/></button></div>
          {orders.length ? orders.slice(0,3).map(order => <div className="lx-customer-recent-row" key={order.id}><span className="lx-recent-order-icon"><Package size={18}/></span><div><b>{order.items.map(item => item.name).join(', ')}</b><small>Order #LXB-{String(order.id).slice(-5).toUpperCase()} · {new Date(order.createdAt).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'})} · {order.items.reduce((n,item)=>n+item.quantity,0)} item(s)</small></div><span className={'lx-order-status lx-status-'+String(order.status).toLowerCase().replace(/[^a-z]+/g,'-')}>{String(order.status).replaceAll('_',' ')}</span><strong>{naira(order.amount)}</strong></div>) : <div className="lx-customer-empty"><span>▣</span><b>No purchases yet</b><p>No purchases yet. Your completed purchases will appear here.</p><button type="button" onClick={onClose}>Explore marketplace</button></div>}
        </section>
        <section className="lx-customer-recent">
          <div className="lx-customer-recent-head"><div><h2>Wallet Transactions</h2><p>Your existing wallet activity.</p></div><button type="button" onClick={() => navigateToTab('wallet')}>View history <ArrowLeft size={15}/></button></div>
          {walletTransactions.length ? walletTransactions.slice(0,4).map((item:any,index:number) => <div className="lx-customer-recent-row" key={String(item.id ?? item.reference ?? index)}><span className="lx-recent-order-icon"><Wallet size={17}/></span><div><b>{String(item.description ?? item.type ?? item.reference ?? 'Wallet transaction').replaceAll('_',' ')}</b><small>{item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'}) : 'Date unavailable'}</small></div><strong>{item.amountKobo != null ? naira(Number(item.amountKobo)) : item.amount != null ? String(item.amount) : '—'}</strong></div>) : <div className="lx-customer-empty"><p>No wallet transactions recorded yet.</p></div>}
        </section>
        <section className="lx-customer-recent">
          <div className="lx-customer-recent-head"><div><h2>Boost Socials orders</h2><p>Your existing social promotion orders.</p></div><button type="button" onClick={() => onOpenService?.('Boost Socials')}>Open Boost Socials</button></div>
          {customerBoostOrders.length ? customerBoostOrders.slice(0,4).map((item:any,index:number) => <div className="lx-customer-recent-row" key={String(item.id ?? index)}><span className="lx-recent-order-icon"><Package size={17}/></span><div><b>Order #LXB-{String(item.id ?? '').slice(-5).toUpperCase() || '—'}</b><small>{item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'}) : 'Date unavailable'} · {item.serviceName ?? item.service ?? 'Boost Socials'}</small></div><span className={'lx-order-status lx-status-'+String(item.status ?? 'pending').toLowerCase().replace(/[^a-z]+/g,'-')}>{String(item.status ?? 'pending').replaceAll('_',' ')}</span><strong>{item.amountKobo != null ? naira(Number(item.amountKobo)) : item.price != null ? String(item.price) : '—'}</strong></div>) : <div className="lx-customer-empty"><p>No Boost Socials orders recorded yet.</p></div>}
        </section>
      </>}

      {!admin && tab === 'profile' && <section className="lx-customer-profile" style={{...styles.card,maxWidth:760}}>
        <span className="lx-dashboard-kicker">YOUR ACCOUNT</span><h2 style={{margin:'6px 0',color:'#0A1931'}}>My Profile</h2><p style={{color:'#5A5A5A'}}>Manage your personal details and profile picture.</p>
        <div className="lx-profile-edit-avatar"><div className="lx-profile-photo">{profileAvatarFile ? <img src={URL.createObjectURL(profileAvatarFile)} alt="Selected profile picture preview" /> : profileAvatarUrl ? <img src={profileAvatarUrl} alt="Your profile picture" /> : <span aria-label="Profile initials">{(profileName || user.email || 'Customer').trim().split(/\\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()).join('')}</span>}</div><div><b>Profile picture</b><p>Upload a clear JPG, PNG or WEBP image. Maximum size: 5 MB.</p><div className="lx-profile-photo-actions"><button type="button" style={styles.button} disabled={profileBusy} onClick={() => profileFileRef.current?.click()}>{profileAvatarUrl || profileAvatarFile ? 'Change picture' : 'Upload profile picture'}</button>{profileAvatarFile && <button type="button" className="lx-profile-photo-cancel" disabled={profileBusy} onClick={() => {setProfileAvatarFile(null);if(profileFileRef.current)profileFileRef.current.value='';}}>Remove selection</button>}</div><input ref={profileFileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => {const file=event.target.files?.[0];if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type.toLowerCase())){setMessage('Please choose a JPG, PNG or WEBP image.');event.target.value='';return;}if(file.size>5*1024*1024){setMessage('Please choose an image smaller than 5 MB.');event.target.value='';return;}setProfileAvatarFile(file);}} />{profileAvatarFile && <small className="lx-profile-photo-selected">{profileAvatarFile.name} selected — save your profile to publish it.</small>}</div></div>
        <div className="lx-profile-edit-fields"><label>Full name<input style={styles.input} value={profileName} maxLength={100} onChange={event=>setProfileName(event.target.value)} placeholder="Enter your name" /></label><label>Email address<input style={{...styles.input,background:'#f3f5f8',color:'#64748b'}} value={user.email || ''} readOnly /></label></div>
        <p style={{color:'#5A5A5A',fontSize:13}}>Your registered email is read-only here. Changing it requires a separate secure verification process.</p>
        <button type="button" style={{...styles.button,marginTop:12}} disabled={profileBusy} onClick={()=>void saveCustomerProfile()}>{profileBusy?'Saving profile…':'Save profile changes'}</button>
      </section>}
      {!admin && tab === 'wallet' && <section style={styles.card}>
        <h2 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 9 }}><Wallet color="#b58d47" /> My LogifyX Wallet</h2>
        <label>Amount to fund (₦)<input type="number" min="100" max="5000000" step="1" style={styles.input} value={topupAmount} onChange={e => setTopupAmount(e.target.value)} /></label>
        <p style={{ color: '#778397', fontSize: 12, marginTop: 12 }}>Wallet funding is available by OPay transfer only. Your balance is updated after the transfer is verified by LogifyX.</p>
        <div style={{ marginTop: 18, padding: 16, border: '1px solid #e7dcc6', borderRadius: 14, background: '#fffdf8' }}>
          <b style={{ color: '#172940' }}>Fund your wallet with OPay</b>
          <p style={{ color: '#778397', fontSize: 13, margin: '6px 0 12px' }}>Transfer directly to the LogifyX OPay account. Your wallet is credited after manual verification.</p>
          <button type="button" style={{ ...styles.button, background: '#b58d47', color: '#102746' }} disabled={walletBusy} onClick={() => setShowBankTransfer(value => !value)}>{showBankTransfer ? 'Hide OPay details' : 'Show OPay transfer details'}</button>
          {showBankTransfer && <div style={{ marginTop: 16 }}>
            <div style={{ background: '#102746', color: '#fff', borderRadius: 12, padding: 16 }}>
              <small style={{ color: '#d8c49d', letterSpacing: '.12em' }}>TRANSFER TO</small>
              <div style={{ marginTop: 10, lineHeight: 1.9 }}><div>Bank: <b>OPay</b></div><div>Account name: <b>TIMOTHY CHISOM OGUGBUAJA</b></div><div>Account number: <b style={{ fontSize: 19, letterSpacing: '.04em' }}>6111768308</b></div><div>Amount: <b style={{ fontSize: 20, color: '#f0cf88' }}>₦{Number(topupAmount || 0).toLocaleString('en-NG')}</b></div></div>
            </div>
            <p style={{ color: '#778397', fontSize: 12, lineHeight: 1.6 }}>Transfer the exact amount above, then enter the transaction reference from your receipt. Do not submit until your transfer is complete. Your balance remains unchanged until the owner confirms receipt in OPay.</p>
            <label>Transfer reference<input style={styles.input} value={transferReference} maxLength={100} onChange={e => setTransferReference(e.target.value)} placeholder="Enter bank transfer reference" /></label>
            <label style={{display:"block",marginTop:12}}>Promo code (optional)<input style={styles.input} value={promoCode} maxLength={24} autoCapitalize="characters" onChange={e=>setPromoCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g,""))} placeholder="Enter your promo code" /></label>
            <small style={{display:"block",color:"#778397",marginTop:5}}>Eligible first-deposit bonuses are credited only after your OPay transfer is verified.</small>
            <button type="button" style={{ ...styles.button, marginTop: 12 }} disabled={walletBusy} onClick={() => void submitBankTransfer()}>{walletBusy ? 'Submitting request…' : 'I have transferred — submit for verification'}</button>
          </div>}
        </div>
        {(() => {
          const internal = (item:any) => /reservation captured|purchase attempt claimed|wallet reservation|provider order wallet reservation/i.test(String(item.description||item.reason||item.entryType||''));
          const orderKey = (item:any) => String(item.orderId || item.reference || item.relatedReference || item.metadata?.orderId || item.metadata?.reference || item.id);
          const grouped = new Map<string, any[]>();
          walletTransactions.forEach((item:any) => {
            const key = orderKey(item);
            const rows = grouped.get(key) || [];
            rows.push(item); grouped.set(key, rows);
          });
          const cards = [...grouped.entries()].map(([key,rows]) => {
            const sorted = [...rows].sort((a,b)=>new Date(a.createdAt||0).getTime()-new Date(b.createdAt||0).getTime());
            const refund = sorted.find((x:any)=>/marketplace_refund|provider_cancellation_refund|refund/i.test([x.type,x.entryType,x.customerDescription,x.description,x.reason].map(v=>String(v||'')).join(' ')));
            const debit = sorted.find((x:any)=>String(x.type||x.direction||'').toLowerCase()==='debit' || String(x.type||'').toLowerCase()==='promo_bonus_debit' || Number(x.amountKobo)<0);
            const primary = debit || sorted[0];
            const isRefund = Boolean(refund) || sorted.some((x:any)=>x.walletState==='refunded' || /marketplace_refund|provider_cancellation_refund|finalization_release|cancellation_refund/i.test([x.type,x.entryType,x.description,x.reason].map(v=>String(v||'')).join(' ')));
            const isPromoCredit = sorted.some((x:any)=>String(x.type||'').toLowerCase()==='promo_bonus_credit');
            const isTopup = (isPromoCredit || sorted.some((x:any)=>/top.?up|deposit|funding/i.test(String(x.entryType||x.description||x.type||'')))) && !debit;
            const displayRow = refund || sorted.find((x:any)=>/^Payment for Order /i.test(String(x.customerDescription||''))) || sorted.find((x:any)=>/^Refund for Order /i.test(String(x.customerDescription||''))) || primary;
            const description = String(isPromoCredit?'First-deposit promotional bonus':isTopup?'Wallet top-up':displayRow.customerDescription||displayRow.description||displayRow.reason||displayRow.productName||displayRow.serviceName||'Wallet transaction')
              .replace(/provider order reservation captured|single provider purchase attempt claimed|provider order wallet reservation/ig,'')
              .replace(/supplier confirmed the boost order was not placed/ig,'The order could not be completed')
              .trim() || (isPromoCredit?'First-deposit promotional bonus':isTopup?'Wallet top-up':'Order payment');
            const splitRows=sorted.filter((x:any)=>['debit','promo_bonus_debit','marketplace_refund','promo_bonus_refund','promo_bonus_credit'].includes(String(x.type||'').toLowerCase()));
            const amount = splitRows.length ? splitRows.reduce((sum:number,x:any)=>sum+Math.abs(Number(x.amountKobo)||Number(x.amount)||0),0) : Math.max(...sorted.map((x:any)=>Math.abs(Number(x.amountKobo)||Number(x.amount)||0)));
            const captured = sorted.some((x:any)=>/finalization_capture|reservation captured/i.test(String(x.type||x.entryType||x.description||'')));
            const released = sorted.some((x:any)=>/finalization_release|cancellation_refund/i.test(String(x.type||x.entryType||x.description||'')));
            const walletPending = sorted.some((x:any)=>x.walletState==='reserved');
            const statusText = isRefund || released ? 'REFUNDED' : walletPending ? 'RESERVED' : captured ? 'COMPLETED' : String(primary.status||'pending').replaceAll('_',' ').toUpperCase();
            return {key,rows:sorted,primary,refund,isRefund,isTopup,description,amount,statusText,createdAt:primary.createdAt||sorted[0]?.createdAt};
          }).filter((card:any)=>!card.rows.every(internal))
            .sort((a:any,b:any)=>new Date(b.createdAt||0).getTime()-new Date(a.createdAt||0).getTime());
          const spentMonth = walletSpentThisMonthKobo;
          const reserved = walletReservedKobo;
          const visible = cards.filter((card:any)=>{
            const typeOk = walletFilter==='all' || (walletFilter==='topups' && card.isTopup) || (walletFilter==='refunds' && card.isRefund) || (walletFilter==='orders' && !card.isTopup && !card.isRefund);
            const haystack = [card.description,card.key,...card.rows.map((x:any)=>x.orderId||x.reference||'')].join(' ').toLowerCase();
            return typeOk && haystack.includes(walletSearch.trim().toLowerCase());
          });
          const money = (amount:number) => '₦'+(Math.abs(amount)/100).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2});
          return <>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(135px,1fr))',gap:10,margin:'18px 0'}}>
              <div style={{padding:14,borderRadius:12,background:'#f4f7fb'}}><small style={{color:'#64748b'}}>Available balance</small><b style={{display:'block',fontSize:23,color:'#102746'}}>{naira(walletBalance)}</b></div>
              <div style={{padding:14,borderRadius:12,background:'#fff7e8'}}><small style={{color:'#a66a13'}}>Promotional bonus · purchases only</small><b style={{display:'block',fontSize:20,color:'#8a5a12'}}>{naira(bonusBalanceKobo)}</b></div>
              <div style={{padding:14,borderRadius:12,background:'#f4f7fb'}}><small style={{color:'#64748b'}}>Total deposited</small><b style={{display:'block',fontSize:20,color:'#172940'}}>{money(walletLifetimeDepositedKobo)}</b></div>
              <div style={{padding:14,borderRadius:12,background:'#f4f7fb'}}><small style={{color:'#64748b'}}>Total spent</small><b style={{display:'block',fontSize:20,color:'#172940'}}>{money(walletLifetimeSpentKobo)}</b></div>
              <div style={{padding:14,borderRadius:12,background:'#fff7e8'}}><small style={{color:'#a66a13'}}>Refunds received</small><b style={{display:'block',fontSize:18,color:'#a66a13'}}>{money(walletLifetimeRefundedKobo)}</b></div>
              <div style={{padding:14,borderRadius:12,background:'#fff7e8'}}><small style={{color:'#a66a13'}}>Reserved / on hold</small><b style={{display:'block',fontSize:18,color:'#a66a13'}}>{money(reserved)}</b></div>
              <div style={{padding:14,borderRadius:12,background:'#f4f7fb'}}><small style={{color:'#64748b'}}>Spent this month</small><b style={{display:'block',fontSize:20,color:'#172940'}}>{money(spentMonth)}</b></div>
            </div>
            {walletTransactions.filter((item:any)=>item.refundNotification).map((item:any,index:number)=>{const n=item.refundNotification;return <article key={item.id||index} role="status" style={{marginTop:12,padding:14,border:'1px solid #d9eadf',borderRadius:12,background:'#f1faf4',color:'#173d2a'}}><b>{String(n.title||'Your refund has been added')}</b><p style={{margin:'7px 0',fontSize:13}}>Order {String(n.orderId||item.orderId||item.reference||'—')} · {String(n.product||'Product')}</p><p style={{margin:'4px 0',fontSize:13}}>Amount refunded: <b>{money(Number(n.amountKobo)||Number(item.amountKobo)||0)}</b></p><p style={{margin:'4px 0',fontSize:13}}>Reason: {String(n.reason||'The order could not be delivered.')}</p><p style={{margin:'4px 0',fontSize:13}}>New wallet balance: <b>{naira(walletBalance)}</b></p><p style={{margin:'4px 0',fontSize:13}}>Refund destination: {String(n.destination||'LogifyX wallet')}</p></article>;})}
            <h3 style={{marginTop:26}}>Wallet transactions</h3>
            <div style={{display:'flex',gap:7,flexWrap:'wrap',marginBottom:12}}>
              {(['all','topups','orders','refunds'] as const).map(value=><button key={value} type="button" onClick={()=>setWalletFilter(value)} style={{border:'1px solid '+(walletFilter===value?'#102746':'#d8e0e9'),background:walletFilter===value?'#102746':'#fff',color:walletFilter===value?'#fff':'#344054',borderRadius:20,padding:'8px 13px',fontWeight:700}}>{value==='all'?'All':value==='topups'?'Top-ups':value==='orders'?'Orders':'Refunds'}</button>)}
            </div>
            <input aria-label="Search wallet transactions" value={walletSearch} onChange={e=>setWalletSearch(e.target.value)} placeholder="Search by order ID or service name" style={{...styles.input,margin:'0 0 14px'}}/>
            {visible.length ? visible.map((card:any)=>{
              const outgoing=!card.isTopup&&!card.isRefund;
              const refunded=card.isRefund;
              return <button type="button" key={card.key} onClick={()=>setWalletSelected(card)} style={{width:'100%',textAlign:'left',display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:12,padding:14,marginBottom:9,border:'1px solid #e5eaf0',borderRadius:13,background:'#fff',color:'#172940',cursor:'pointer',minWidth:0}}>
                <span style={{display:'flex',gap:10,minWidth:0}}><span style={{fontSize:21}}>{card.isTopup?'↗':refunded?'↩':'🛍️'}</span><span style={{minWidth:0}}><b style={{display:'block',overflowWrap:'anywhere'}}>{card.description}</b><small style={{display:'block',color:'#778397',marginTop:4}}>{card.createdAt?new Date(card.createdAt).toLocaleString('en-US',{month:'numeric',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}):'Date unavailable'} · {card.primary.orderId||card.primary.reference||card.key}</small><small style={{display:'block',marginTop:5,color:refunded?'#16804a':outgoing?'#a33':'#16804a',fontWeight:800}}>{refunded?'Money returned to your wallet':outgoing?'Wallet payment':'Wallet credit'} · {card.statusText}</small></span></span>
                <span style={{whiteSpace:'nowrap',fontWeight:800,color:refunded||card.isTopup?'#16804a':'#a33'}}>{refunded?'+':outgoing?'-':'+'}{money(card.amount)}</span>
              </button>;
            }) : <p style={{color:'#778397'}}>No transactions yet. Top up your wallet to start.</p>}
            {walletSelected&&<div role="dialog" aria-modal="true" style={{position:'fixed',inset:0,zIndex:200,background:'rgba(10,20,35,.48)',display:'grid',placeItems:'center',padding:14}} onClick={()=>setWalletSelected(null)}><section onClick={e=>e.stopPropagation()} style={{background:'#fff',borderRadius:16,padding:20,width:'min(480px,100%)',maxHeight:'85vh',overflowY:'auto',boxShadow:'0 20px 60px rgba(0,0,0,.2)'}}><div style={{display:'flex',justifyContent:'space-between',gap:12}}><h3 style={{marginTop:0}}>Transaction details</h3><button type="button" onClick={()=>setWalletSelected(null)} aria-label="Close details">✕</button></div><b>{walletSelected.description}</b><p style={{color:'#667085',fontSize:13}}>{walletSelected.primary.orderId||walletSelected.primary.reference||walletSelected.key}</p><div style={{fontWeight:800,color:walletSelected.isRefund?'#16804a':'#102746',fontSize:22}}>{walletSelected.isRefund?'+':''}{walletSelected.isTopup?'+':walletSelected.isRefund?'':'-'}{money(walletSelected.amount)}</div><h4>Timeline</h4>{walletSelected.rows.map((row:any,index:number)=><div key={row.id||index} style={{borderLeft:'2px solid #d8e0e9',padding:'3px 0 12px 12px',marginLeft:4}}><b style={{fontSize:13}}>{new Date(row.createdAt||Date.now()).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',second:'2-digit'})} · {String(row.customerDescription||row.description||row.entryType||row.reason||row.status||'Wallet update').replaceAll('_',' ')}</b><small style={{display:'block',color:'#667085'}}>{row.status?String(row.status).toUpperCase():''}</small></div>)}<div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:12}}><button type="button" style={styles.button} onClick={()=>{setWalletSelected(null);navigateToTab('support');}}>Contact Support</button>{/fail|reject|refund/i.test(walletSelected.statusText)&&<button type="button" style={{...styles.button,background:'#b58d47',color:'#102746'}} onClick={()=>{setWalletSelected(null);setMessage('To avoid duplicate charges, contact support to confirm the supplier outcome before retrying this order.');navigateToTab('support');}}>Retry Order</button>}</div></section></div>}
            <button style={{...styles.button,marginTop:14,background:'#fff',color:'#14243a',border:'1px solid #d8e0e9'}} onClick={()=>void load()}><RefreshCw size={15}/> Refresh wallet</button>
          </>;
        })()}
      </section>}
      {!admin && tab === 'orders' && <section style={styles.card}>
        <h2 style={{ marginTop: 0 }}>Transaction history</h2>
        {busy ? <p>Loading your orders…</p> : orders.length ? orders.map(order => {
          const status = String(order.status || '').toLowerCase();
          const fulfillment = String(order.fulfillmentStatus || '').toLowerCase();
          const refundEligible = ['paid','approved_manually'].includes(String(order.paymentStatus||'')) && (['cancelled','canceled','failed','payment_rejected'].includes(status) || ['cancelled','canceled','failed','refunded'].includes(fulfillment));
          const canCancel = status === 'pending' && order.paymentStatus === 'awaiting_customer_transfer' && !String(order.transferReference || '').trim();
          return <div key={order.id} className="lx-order-row">
            <div><b>{(order.items || []).map(item => item.name).join(', ') || 'LogifyX order'}</b><small>{order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Date unavailable'}</small>{(order.items || []).map(item => { const meta = productDetails(item.id); return <small key={item.id}>{meta?.category || 'Digital product'} · Qty {item.quantity}</small>; })}</div>
            <div><b>{naira(order.amount)}</b><small>{status.toUpperCase()} · {fulfillment.replaceAll('_', ' ').toUpperCase()}</small>
              {order.refundRequest ? <small style={{display:'block',color:'#9a7428',marginTop:5}}>Refund request: {String(order.refundRequest.status||'submitted').replaceAll('_',' ').toUpperCase()}</small> : refundEligible ? <button type="button" disabled={busy} style={{...styles.button,marginTop:8,background:'#fff',color:'#9a3b32',border:'1px solid #e7c9c5',padding:'7px 10px',fontSize:12}} onClick={async()=>{const reason=window.prompt('Please explain why you are requesting a refund for order '+order.id+' (10–1,000 characters):');if(reason===null)return;if(reason.trim().length<10||reason.trim().length>1000){setMessage('Please enter a reason between 10 and 1,000 characters.');return;}setBusy(true);try{const result=await api.post('/api/account/refund-request',{orderId:order.id,reason:reason.trim()});setMessage(result.data?.message||'Refund request submitted.');await load();}catch(error){setMessage(error instanceof Error?error.message:'Refund request could not be submitted.');}finally{setBusy(false);}}}>Request refund</button> : null}
              <div style={{display:'flex',gap:7,flexWrap:'wrap',marginTop:8}}>
                <button type="button" style={{...styles.button,padding:'7px 10px',fontSize:12}} onClick={()=>setSelectedOrder(order)}>View details</button>
                {canCancel && <button type="button" disabled={busy} style={{...styles.button,padding:'7px 10px',fontSize:12,background:'#fff',color:'#9a3b32',border:'1px solid #e7c9c5'}} onClick={()=>void cancelCustomerOrder(order)}>{busy?'Cancelling…':'Cancel order'}</button>}
              </div>
            </div>
          </div>;
        }) : <p style={{ color: '#778397' }}>No marketplace purchases are linked to this account yet.</p>}
        {selectedOrder && <div role="dialog" aria-modal="true" aria-labelledby="lx-order-detail-title" style={{position:'fixed',inset:0,zIndex:220,background:'rgba(10,20,35,.55)',display:'grid',placeItems:'center',padding:14}} onClick={()=>setSelectedOrder(null)}>
          <section onClick={event=>event.stopPropagation()} style={{background:'#fff',color:'#172940',borderRadius:16,padding:20,width:'min(560px,100%)',maxHeight:'88vh',overflowY:'auto',boxShadow:'0 20px 60px rgba(0,0,0,.24)'}}>
            <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center'}}><h3 id="lx-order-detail-title" style={{margin:'0 0 12px'}}>Order details</h3><button type="button" aria-label="Close order details" onClick={()=>setSelectedOrder(null)} style={{border:0,background:'transparent',fontSize:22,cursor:'pointer'}}>×</button></div>
            <small style={{display:'block',color:'#64748b',overflowWrap:'anywhere'}}>Order reference: {selectedOrder.id}</small>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:10,margin:'14px 0'}}>
              <div style={{background:'#f5f7fa',padding:12,borderRadius:10}}><small>Order total</small><b style={{display:'block',fontSize:20}}>{naira(selectedOrder.amount)}</b></div>
              <div style={{background:'#f5f7fa',padding:12,borderRadius:10}}><small>Order status</small><b style={{display:'block'}}>{String(selectedOrder.status).replaceAll('_',' ').toUpperCase()}</b></div>
              <div style={{background:'#f5f7fa',padding:12,borderRadius:10}}><small>Fulfilment</small><b style={{display:'block'}}>{String(selectedOrder.fulfillmentStatus).replaceAll('_',' ').toUpperCase()}</b></div>
              <div style={{background:'#f5f7fa',padding:12,borderRadius:10}}><small>Payment</small><b style={{display:'block'}}>{String(selectedOrder.paymentStatus||'not recorded').replaceAll('_',' ').toUpperCase()}</b></div>
            </div>
            <h4>Items</h4>
            {(selectedOrder.items||[]).map((item,index)=><div key={item.id+'-'+index} style={{display:'flex',justifyContent:'space-between',gap:12,padding:'8px 0',borderBottom:'1px solid #edf0f3'}}><span>{item.name}<small style={{display:'block',color:'#64748b'}}>Quantity: {item.quantity}</small></span><b>{item.unitPrice != null ? naira(item.unitPrice*item.quantity*100) : '—'}</b></div>)}
            <p><small style={{color:'#64748b'}}>Order date: {selectedOrder.createdAt ? new Date(selectedOrder.createdAt).toLocaleString() : 'Unavailable'}</small></p>
            {selectedOrder.transferReference && <p><b>Submitted transfer reference:</b> {selectedOrder.transferReference}</p>}
            {selectedOrder.refundRequest && <div style={{padding:12,background:'#fff8e8',borderRadius:10,marginTop:12}}><b>Refund request: {String(selectedOrder.refundRequest.status||'submitted').replaceAll('_',' ').toUpperCase()}</b>{selectedOrder.refundRequest.reason && <p style={{marginBottom:0}}>{selectedOrder.refundRequest.reason}</p>}</div>}
            {selectedOrder.deliveredAccounts?.length ? <><h4>Delivered account details</h4>{selectedOrder.deliveredAccounts.map((item,index)=><div key={index} style={{padding:12,background:'#f5f7fa',borderRadius:10,marginBottom:8}}><b>{item.productName}</b><p style={{overflowWrap:'anywhere'}}>Account: {item.account}</p>{item.password && <p>Password: {item.password}</p>}{item.notes && <p>Notes: {item.notes}</p>}</div>)}</> : null}
            {selectedOrder.deliveredFiles?.length ? <><h4>Delivered files</h4>{selectedOrder.deliveredFiles.map((item,index)=><div key={index} style={{padding:10,background:'#f5f7fa',borderRadius:9,marginBottom:6}}>{item.productName} · {item.fileName}</div>)}</> : null}
            {String(selectedOrder.status).toLowerCase()==='pending' && selectedOrder.paymentStatus==='awaiting_customer_transfer' && !String(selectedOrder.transferReference||'').trim() && <button type="button" disabled={busy} style={{...styles.button,marginTop:12,background:'#fff',color:'#9a3b32',border:'1px solid #e7c9c5'}} onClick={()=>void cancelCustomerOrder(selectedOrder)}>Cancel unpaid order</button>}
            <p style={{fontSize:12,color:'#64748b',lineHeight:1.5,marginTop:14}}>Paid or payment-review orders cannot be cancelled automatically. If you have transferred money, contact support so the payment can be verified before any cancellation or refund is considered.</p>
            <button type="button" style={{...styles.button,marginTop:8}} onClick={()=>{setSelectedOrder(null);navigateToTab('support');setSupportQuestion('I need help with order '+selectedOrder.id+'.');}}>Contact support about this order</button>
          </section>
        </div>}
        <h3 style={{ marginTop: 26, color: '#172940' }}>SMS Number orders</h3>
        {numberOrdersBusy ? <p>Loading number orders…</p> : numberOrders.length ? numberOrders.map((order:any) => {
          const status = String(order.status || 'processing').toLowerCase();
          const canCancel = !!order.number && !order.code && String(order.paymentStatus || '').toLowerCase() === 'provider_pending' && !/^(completed|complete|success|successful|cancelled|canceled|expired|refunded|released|failed|provider_failed|cancel_pending)$/i.test(status);
          return <article key={order.id} style={{border:'1px solid #e5eaf0',borderRadius:12,padding:14,marginTop:10}}>
            <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><b>{order.service || 'SMS activation'}{order.country ? ' · '+order.country : ''}</b><strong>{naira(Math.round(Number(order.priceNaira||0)*100))}</strong></div>
            <small style={{display:'block',color:'#778397',marginTop:5}}>Order {order.id} · {order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Date unavailable'}</small>
            <div style={{marginTop:7,fontSize:12,fontWeight:800,color:['released','refunded','cancelled','provider_failed'].includes(status)?'#16804a':'#9a7428'}}>{status.replaceAll('_',' ').toUpperCase()}</div>
            {order.number && <p style={{margin:'8px 0 3px'}}>Number: <b>{order.number}</b></p>}
            {order.code && <p style={{margin:'4px 0'}}>Verification code: <b style={{fontSize:18}}>{order.code}</b></p>}
            {status==='released' && <small style={{display:'block',color:'#16804a',marginTop:7}}>The reserved amount was returned to your LogifyX wallet. This was a reservation release, not a separate refund of a completed supplier charge.</small>}
            {canCancel && <button type="button" disabled={busy} style={{...styles.button,marginTop:9,background:'#fff',color:'#9a3b32',border:'1px solid #e7c9c5',padding:'7px 10px',fontSize:12}} onClick={async()=>{if(!window.confirm('Cancel this number activation? The supplier must confirm cancellation before the reserved amount is returned.'))return;setBusy(true);setNumberOrderMessages(current=>({...current,[order.id]:''}));try{const result=await api.post('/api/numbers/cancel',{orderId:order.id});setNumberOrderMessages(current=>({...current,[order.id]:result.data?.message||'Cancellation status updated.'}));const refreshed=await api.get('/api/numbers/orders');setNumberOrders(Array.isArray(refreshed.data?.orders)?refreshed.data.orders:[]);const wallet=await api.get('/api/wallet');setWalletBalance(Number(wallet.data?.balanceKobo)||0);setWalletReservedKobo(Number(wallet.data?.reservedKobo)||0);setWalletTransactions(Array.isArray(wallet.data?.transactions)?wallet.data.transactions:[]);}catch(error){setNumberOrderMessages(current=>({...current,[order.id]:error instanceof Error?error.message:'Cancellation could not be completed safely.'}));}finally{setBusy(false);}}}>Cancel number</button>}
            {numberOrderMessages[order.id] && <small role="status" style={{display:'block',marginTop:7,color:'#8a5a16'}}>{numberOrderMessages[order.id]}</small>}
            <button type="button" style={{...styles.button,marginTop:8,background:'#fff',color:'#14243a',border:'1px solid #d8e0e9',padding:'7px 10px',fontSize:12}} onClick={()=>setSelectedNumberOrder(order)}>View details</button>
          </article>;
        }) : <p style={{color:'#778397'}}>No SMS number orders yet. Your purchases will appear here.</p>}
        <button type="button" style={{...styles.button,marginTop:14,background:'#fff',color:'#14243a',border:'1px solid #d8e0e9'}} disabled={numberOrdersBusy} onClick={async()=>{setNumberOrdersBusy(true);try{const result=await api.get('/api/numbers/orders');setNumberOrders(Array.isArray(result.data?.orders)?result.data.orders:[]);}catch{setMessage('Number order history could not be refreshed.');}finally{setNumberOrdersBusy(false);}}}><RefreshCw size={15}/> Refresh number orders</button>
        {selectedNumberOrder && <div role="dialog" aria-modal="true" aria-labelledby="lx-sms-detail-title" style={{position:'fixed',inset:0,zIndex:225,background:'rgba(10,20,35,.55)',display:'grid',placeItems:'center',padding:14}} onClick={()=>setSelectedNumberOrder(null)}><section onClick={event=>event.stopPropagation()} style={{background:'#fff',color:'#172940',borderRadius:16,padding:20,width:'min(480px,100%)',maxHeight:'85vh',overflowY:'auto',boxShadow:'0 20px 60px rgba(0,0,0,.24)'}}><div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center'}}><h3 id="lx-sms-detail-title" style={{margin:'0 0 12px'}}>SMS order details</h3><button type="button" aria-label="Close SMS order details" onClick={()=>setSelectedNumberOrder(null)}>×</button></div><p><small>Order reference: {selectedNumberOrder.id}</small></p><p><b>Service:</b> {selectedNumberOrder.service||'SMS activation'}</p><p><b>Country:</b> {selectedNumberOrder.country||'—'}</p><p><b>Status:</b> {String(selectedNumberOrder.status||'processing').replaceAll('_',' ').toUpperCase()}</p><p><b>Amount:</b> {naira(Math.round(Number(selectedNumberOrder.priceNaira||0)*100))}</p>{selectedNumberOrder.number&&<p><b>Number:</b> {selectedNumberOrder.number}</p>}{selectedNumberOrder.code&&<p><b>Verification code:</b> {selectedNumberOrder.code}</p>}<p><small>Created: {selectedNumberOrder.createdAt?new Date(selectedNumberOrder.createdAt).toLocaleString():'Unavailable'}</small></p>{String(selectedNumberOrder.status||'').toLowerCase()==='released'&&<p style={{color:'#16804a'}}>The reserved amount was returned to your LogifyX wallet. This was not a separate refund of a completed supplier charge.</p>}<button type="button" style={styles.button} onClick={()=>{setSelectedNumberOrder(null);navigateToTab('support');setSupportQuestion('I need help with SMS order '+selectedNumberOrder.id+'.');}}>Contact support about this order</button></section></div>}
        <h3 style={{ marginTop: 26, color: '#172940' }}>eSIM orders</h3>
        {esimOrdersBusy ? <p>Loading eSIM orders…</p> : esimOrders.length ? esimOrders.map(order => {
          const delivery = order.delivery ?? {};
          const deliveryText = (key:string) => typeof delivery[key] === 'string' ? String(delivery[key]) : '';
          return <article key={order.id} style={{ border:'1px solid #e5eaf0', borderRadius:12, padding:14, marginTop:10 }}>
            <div style={{ display:'flex', justifyContent:'space-between', gap:12, flexWrap:'wrap' }}><b>{order.planName || 'eSIM package'}{order.destination ? ' · '+order.destination : ''}</b><strong>{naira(order.amountKobo)}</strong></div>
            <small style={{ display:'block', color:'#778397', marginTop:5 }}>Order {order.id} · {order.data || 'Data package'} · {order.validity || 'Validity not listed'} · {order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Date unavailable'}</small>
            <div style={{ marginTop:7, fontSize:12, fontWeight:800, color:order.status==='captured'?'#16804a':'#9a7428' }}>{String(order.status).replaceAll('_',' ').toUpperCase()}</div>
            {order.delivery && <div style={{ marginTop:12, padding:12, background:'#f8fafc', borderRadius:9 }}>
              <b style={{ fontSize:13 }}>Your eSIM activation details</b>
              {deliveryText('qrCodeUrl') && <p><a href={deliveryText('qrCodeUrl')} target="_blank" rel="noreferrer">Open eSIM QR code</a></p>}
              {deliveryText('shortUrl') && <p><a href={deliveryText('shortUrl')} target="_blank" rel="noreferrer">Open activation link</a></p>}
              {deliveryText('iccid') && <p><small>ICCID: {deliveryText('iccid')}</small></p>}
              {deliveryText('activationCode') && <p><small>Activation code: {deliveryText('activationCode')}</small></p>}
              {deliveryText('smdpAddress') && <p><small>SM-DP+ address: {deliveryText('smdpAddress')}</small></p>}
              {deliveryText('matchingId') && <p><small>Matching ID: {deliveryText('matchingId')}</small></p>}
            </div>}
            {order.deliveryUnavailable && <small style={{ display:'block', color:'#9a7428', marginTop:8 }}>Activation details are temporarily unavailable. Contact support with this order reference.</small>}
          </article>;
        }) : <p style={{ color:'#778397' }}>No eSIM orders yet. Your confirmed eSIM purchases will appear here.</p>}
        <button type="button" style={{ ...styles.button, marginTop:14, background:'#fff', color:'#14243a', border:'1px solid #d8e0e9' }} disabled={esimOrdersBusy} onClick={() => { setEsimOrdersBusy(true); void api.get('/api/esimtrade/orders').then(result => setEsimOrders(Array.isArray(result.data?.orders) ? result.data.orders : [])).catch(() => setMessage('eSIM order history could not be refreshed.')).finally(() => setEsimOrdersBusy(false)); }}><RefreshCw size={15}/> Refresh eSIM orders</button>
        <h3 style={{ marginTop: 26, color: '#172940' }}>Social Media Logs orders</h3>
        {logsOrdersBusy ? <p>Loading Social Logs orders…</p> : logsOrders.length ? logsOrders.map((order:any) => <article key={order.id} style={{ border: '1px solid #e5eaf0', borderRadius: 12, padding: 14, marginTop: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><b>{order.productName || ('Social Logs · Category ' + (order.categoryId ?? ''))}</b><strong>{naira(order.amountKobo)}</strong></div>
          <small style={{ display: 'block', color: '#778397', marginTop: 5 }}>Order {order.id} · Qty {order.quantity ?? '—'} · {order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Date unavailable'}</small>
          <div style={{ marginTop: 7, fontSize: 12, fontWeight: 800, color: order.status === 'captured' ? '#16804a' : '#9a7428' }}>{String(order.status || 'pending').replaceAll('_', ' ').toUpperCase()}</div>
          {Array.isArray(order.delivery) && order.delivery.length > 0 && <div style={{ marginTop: 12, padding: 12, background: '#f8fafc', borderRadius: 9 }}><b style={{ fontSize: 13 }}>Your secure delivery</b>{order.delivery.map((item:any,index:number) => <pre key={index} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 12, margin: '8px 0 0' }}>{JSON.stringify(item,null,2)}</pre>)}</div>}
          {order.deliveryUnavailable && <small style={{ display: 'block', color: '#9a7428', marginTop: 8 }}>Delivery is temporarily unavailable. Please contact support with this order reference.</small>}
        </article>) : <p style={{ color: '#778397' }}>No Social Media Logs orders yet. Your purchases will appear here.</p>}
        <button type="button" style={{ ...styles.button, marginTop: 14, background: '#fff', color: '#14243a', border: '1px solid #d8e0e9' }} disabled={logsOrdersBusy} onClick={() => { setLogsOrdersBusy(true); void api.get('/api/xclusiveplugs/logs-orders').then(result => setLogsOrders(Array.isArray(result.data?.orders) ? result.data.orders : [])).catch(() => setMessage('Social Logs order history could not be refreshed.')).finally(() => setLogsOrdersBusy(false)); }}><RefreshCw size={15}/> Refresh Social Logs</button>
        <h3 style={{ marginTop: 26, color: '#172940' }}>Boost Socials — My Orders</h3>
        {customerBoostOrders.length ? customerBoostOrders.map((order:any)=><article key={order.id} style={{border:'1px solid #e5eaf0',borderRadius:12,padding:14,marginTop:10}}>
          <b>{order.serviceName||'Boost Socials'} · {Number(order.quantity)||0}</b>
          <small style={{display:'block',color:'#778397',marginTop:4}}>Reference: {order.providerOrderId || order.id}</small>
          <small style={{display:'block',color:'#778397',marginTop:5}}>Order {order.id} · {order.createdAt?new Date(order.createdAt).toLocaleString():'Date unavailable'}</small>
          <strong style={{display:'block',marginTop:6}}>{naira(Number(order.amountKobo)||0)}</strong>
          <small style={{display:'block',marginTop:4}}>Status: {String(order.status||'pending').replaceAll('_',' ').toUpperCase()}</small>
          {(order.localStatus==='released'||order.localStatus==='refunded')&&<small role="status" style={{display:'block',marginTop:6,color:'#16804a',fontWeight:700}}>Your {naira(Number(order.amountKobo)||0)} wallet reservation has already been returned for this cancelled order. No additional refund request is needed.</small>}
          {order.target&&<small style={{display:'block',overflowWrap:'anywhere',marginTop:4}}>Target: {order.target}</small>}
          {((order.cancelRequested&&!/^(refunded|cancelled|canceled)$/i.test(String(order.localStatus||'')))||(!order.cancelRequested&&order.cancelEligible===true))&&<button type="button" disabled={!!customerBoostActions[order.id]} onClick={()=>void manageCustomerBoostCancellation(order)} style={{...styles.button,marginTop:10,background:'#fff',color:'#a32121',border:'1px solid #e3caca'}}>{customerBoostActions[order.id]?(customerBoostActions[order.id]==='check'?'Checking…':'Submitting…'):order.cancelRequested?'Check cancellation':'Cancel order'}</button>}
          {customerBoostMessages[order.id]&&<small role="status" style={{display:'block',color:'#8a5a16',marginTop:7}}>{customerBoostMessages[order.id]}</small>}
        </article>) : <p style={{color:'#778397'}}>No Boost Socials orders yet.</p>}
        <button type="button" style={{...styles.button,marginTop:12,background:'#fff',color:'#14243a',border:'1px solid #d8e0e9'}} onClick={async()=>{try{const result=await api.get('/api/xclusiveplugs/boost-orders');setCustomerBoostOrders(Array.isArray(result.data?.orders)?result.data.orders:[]);}catch{setMessage('Boost Socials order history could not be refreshed.');}}}><RefreshCw size={15}/> Refresh Boost Socials</button>
      </section>}
      {!admin && tab === 'products' && <section style={styles.card}><h2 style={{ marginTop: 0 }}>My purchases</h2>{delivered.length || orders.some(order => (order.deliveredFiles ?? []).length) ? <>{delivered.map((item, index) => <div key={item.orderId + index} className="lx-credential"><b>{item.productName}</b><small>{productDetails(item.productId)?.category || 'Digital product'} · Order {item.orderId}</small><div style={{display:'grid',gap:7,marginTop:8}}><div><small>Account / credential</small><p style={{margin:'3px 0',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{item.account||'—'}</p>{item.account&&<button type="button" style={{...styles.button,padding:'6px 10px',fontSize:12}} onClick={()=>void copy(item.account)}>Copy account</button>}</div>{item.password&&<div><small>Password</small><p style={{margin:'3px 0',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{item.password}</p><button type="button" style={{...styles.button,padding:'6px 10px',fontSize:12}} onClick={()=>void copy(item.password)}>Copy password</button></div>}{item.notes&&<p style={{margin:0,whiteSpace:'pre-wrap'}}>{item.notes}</p>}</div></div>)}{orders.flatMap(order => (order.deliveredFiles ?? []).map(file => ({ ...file, orderId: order.id }))).map((file, index) => <div key={file.orderId + '-file-' + index} className="lx-credential"><b>{file.productName}</b><small>{productDetails(file.productId)?.category || 'Digital product'} · {file.fileName} · Order {file.orderId}</small>{productDetails(file.productId)?.description && <p className="lx-product-description">{productDetails(file.productId)?.description}</p>}<button style={styles.button} onClick={() => void downloadPurchasedFile(file.orderId, file.productId, file.itemId, file.fileName)}><Package size={14} /> Download purchase</button></div>)}</> : <p style={{ color: '#778397' }}>Your delivered purchases will appear here after successful payment and fulfilment.</p>}</section>}
      {!admin && tab === 'support' && <section style={styles.card}>
        <h2 style={{ marginTop: 0 }}>LogifyX Customer Support</h2><p style={{ color: '#778397' }}>Ask about products, payments, orders or downloads. Answers use the current catalogue and your own signed-in order records.</p>
        <p style={{ color: '#778397', marginTop: -6 }}>Email us directly: <a href="mailto:support@logifyx.xyz" style={{ color: '#B58D35', fontWeight: 700 }}>support@logifyx.xyz</a></p>
        <label>How can we help?<textarea style={{ ...styles.input, minHeight: 92 }} value={supportQuestion} maxLength={700} onChange={e => setSupportQuestion(e.target.value)} placeholder="I paid but cannot see my download." /></label>
        <button style={{ ...styles.button, marginTop: 12 }} disabled={aiBusy} onClick={() => void askCustomerSupport()}><Send size={15} /> {aiBusy ? 'Checking…' : 'Ask customer support'}</button>
        {supportAnswer && <div className="lx-ai-answer"><b>AI support response</b><p style={{ whiteSpace: 'pre-wrap' }}>{supportAnswer}</p></div>}
        <div style={{ borderTop: '1px solid #e5eaf0', marginTop: 24, paddingTop: 20 }}>
          <h3>Send a message to a human support agent</h3>
          <p style={{ color: '#778397' }}>This message goes to the LogifyX admin support inbox. You can return here to read the reply.</p>
          <textarea style={{ ...styles.input, minHeight: 90 }} value={supportDraft} maxLength={1000} onChange={e => setSupportDraft(e.target.value)} placeholder="I would like to speak to a manager about my order…" />
          <button style={{ ...styles.button, marginTop: 10 }} disabled={busy} onClick={() => void sendHumanSupportMessage()}><Send size={15} /> {busy ? 'Sending…' : 'Send to human support'}</button>
          <h3 style={{ marginTop: 24 }}>Your support conversations</h3>
          {supportTickets.length ? supportTickets.map(ticket => <div key={ticket.id} className="lx-order-row" style={{ display: 'block' }}><b>Request · {ticket.status.toUpperCase()}</b>{ticket.messages.map((item, index) => <div key={index} style={{ background: item.sender === 'support' ? '#eef5ff' : '#f7f8fa', padding: 12, borderRadius: 10, marginTop: 8 }}><small>{item.sender === 'support' ? 'LogifyX Support' : 'You'} · {new Date(item.createdAt).toLocaleString()}</small><p style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>{item.body}</p></div>)}</div>) : <p style={{ color: '#778397' }}>You have not sent a message to human support yet.</p>}
        </div>
      </section>}
      {tab === 'supportInbox' && admin && <section style={styles.card}>
        <h2 style={{ marginTop: 0 }}>Customer Support Inbox</h2><p style={{ color: '#778397' }}>Read customer messages and reply directly. Replies appear in the customer’s dashboard.</p>
        <button style={{ ...styles.button, marginBottom: 16 }} onClick={() => void load()}><RefreshCw size={15} /> Refresh inbox</button>
        {adminSupportTickets.length ? adminSupportTickets.map(ticket => <div key={ticket.id} className="lx-credential" style={{ marginBottom: 16 }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}><b>{ticket.customerEmail || 'Customer'}</b><small>{ticket.status.toUpperCase()} · {new Date(ticket.lastMessageAt || ticket.createdAt).toLocaleString()}</small></div>{ticket.messages.map((item, index) => <div key={index} style={{ background: item.sender === 'support' ? '#eef5ff' : '#f7f8fa', padding: 12, borderRadius: 10, marginTop: 8 }}><small>{item.sender === 'support' ? 'You / Support' : 'Customer'} · {new Date(item.createdAt).toLocaleString()}</small><p style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>{item.body}</p></div>)}<div style={{ marginTop: 14 }}><b style={{ display: 'block', marginBottom: 8, color: '#17263d' }}>Suggested responses</b><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{supportReplySuggestions.map((suggestion, index) => <button key={index} type="button" disabled={busy} onClick={() => setAdminReply(suggestion)} style={{ border: '1px solid #d8dee8', borderRadius: 18, padding: '8px 12px', background: '#f8f9fc', color: '#17263d', cursor: 'pointer', fontSize: 12, textAlign: 'left' }}>{['Acknowledgement','Payment review','Request details','Being handled','Order update','Resolved','Apology'][index]}</button>)}</div></div><label style={{ display: 'block', marginTop: 12, fontWeight: 700, color: '#17263d' }}>Your reply (editable)</label><textarea style={{ ...styles.input, minHeight: 100 }} value={adminReply} maxLength={1000} onChange={e => setAdminReply(e.target.value)} placeholder="Choose a suggested response above or type your own message…" /><button style={{ ...styles.button, marginTop: 8 }} disabled={busy} onClick={() => void replyToSupportTicket(ticket.id)}><Send size={14} /> Send reply</button></div>) : <p style={{ color: '#778397' }}>No customer messages have arrived yet.</p>}
      </section>}
      {tab === 'marketing' && admin && <section style={styles.card}>
        <h2 style={{ marginTop: 0 }}>Marketing Assistant</h2><p style={{ color: '#778397' }}>Create editable campaign copy from published product details using built-in templates. Drafts are never posted automatically.</p>
        <label>Product<select style={styles.input} value={marketingProductId} onChange={e => setMarketingProductId(e.target.value)}>{managedProducts.filter(p => p.published).map(p => <option key={p.id} value={p.id}>{p.name} · ₦{Number(p.price).toLocaleString('en-NG')}</option>)}</select></label>
        <div className="lx-admin-grid"><label>Platform<select style={styles.input} value={marketingChannel} onChange={e => setMarketingChannel(e.target.value)}><option>Facebook</option><option>Instagram</option><option>WhatsApp</option><option>TikTok</option><option>Email</option></select></label><label>Campaign goal<select style={styles.input} value={marketingGoal} onChange={e => setMarketingGoal(e.target.value)}><option>Product awareness</option><option>Drive sales</option><option>Product launch</option><option>Engagement</option></select></label><label>Tone<select style={styles.input} value={marketingTone} onChange={e => setMarketingTone(e.target.value)}><option>Engaging and professional</option><option>Luxury and premium</option><option>Friendly and simple</option><option>Bold and energetic</option></select></label></div>
        <label>Offer or discount (optional)<input style={styles.input} value={marketingOffer} maxLength={300} onChange={e => setMarketingOffer(e.target.value)} placeholder="Only enter an offer you are actually running." /></label>
        <button style={{ ...styles.button, marginTop: 12 }} disabled={aiBusy || !managedProducts.some(p => p.id === Number(marketingProductId) && p.published)} onClick={() => void generateMarketingCopy()}>{aiBusy ? 'Writing…' : 'Generate marketing copy'}</button>
        {marketingCopy && <div className="lx-ai-answer"><b>Draft — review before publishing</b><p style={{ whiteSpace: 'pre-wrap' }}>{marketingCopy}</p><button style={styles.button} onClick={() => void copy(marketingCopy)}>Copy caption</button></div>}
      </section>}
      {!admin && tab === 'assistant' && <section style={styles.card}>
        <h2 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 9 }}><Bot color="#b58d47" /> LogifyX Product Assistant</h2>
        <p style={{ color: '#778397' }}>Ask about products, pricing or how to place an order. Answers use the current catalogue; the assistant will say when a detail needs staff confirmation.</p>
        <label style={{ display: 'block', fontWeight: 700, fontSize: 13 }}>Your question<textarea style={{ ...styles.input, minHeight: 92 }} value={aiQuestion} maxLength={700} onChange={e => setAiQuestion(e.target.value)} placeholder="Which product would help me launch a business website?" /></label>
        <button style={{ ...styles.button, marginTop: 12, display: 'inline-flex', gap: 8, alignItems: 'center' }} disabled={aiBusy} onClick={() => void askProductAssistant()}><Send size={15} /> {aiBusy ? 'Thinking…' : 'Ask LogifyX'}</button>
        {aiAnswer && <div className="lx-ai-answer"><b>LogifyX Assistant</b><p>{aiAnswer}</p></div>}
      </section>}
      {tab === 'sales' && admin && <section style={styles.card}>
        <h2 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 9 }}><BarChart3 color="#b58d47" /> Stock Forecast & Restock Planner</h2>
        <p style={{ color: '#778397' }}>Owner-only stock planning based on confirmed paid orders and available inventory. It highlights restock priorities and does not invent demand when dated sales history is unavailable. This review is read-only.</p>
        <button style={{ ...styles.button, display: 'inline-flex', gap: 8, alignItems: 'center' }} disabled={aiBusy} onClick={() => void loadSalesInsights()}><Bot size={15} /> {aiBusy ? 'Analysing…' : 'Forecast stock and restock priorities'}</button>
        {salesInsights && <div className="lx-ai-answer"><b>Owner insights</b><p style={{ whiteSpace: 'pre-wrap' }}>{salesInsights}</p></div>}
      </section>}
      {tab === 'banners' && admin && <section className="lx-admin-panel lx-banner-manager">
        <h2>Homepage Banners</h2>
        <p>Upload the banner picture and add the link customers open when they click it.</p>
        <div className="lx-banner-form">
          <label>Banner Picture
            <input style={styles.input} type="file" accept="image/*" disabled={bannerImageBusy||bannerSaveBusy} onChange={e=>{const file=e.currentTarget.files?.[0];if(file)void uploadBannerImage(file);e.currentTarget.value='';}}/>
          </label>
          {bannerImageBusy&&<p role="status">Uploading picture…</p>}
          {(bannerImagePreview||bannerDraft.imageUrl)&&<img className="lx-banner-preview" src={bannerImagePreview||normalizeBannerImageUrl(bannerDraft.imageUrl)} alt="Banner picture preview" onError={()=>setBannerUploadError('Picture preview failed. Please upload the image again.')}/>}
          <label>Link When Picture Is Clicked
            <input style={styles.input} type="url" value={bannerDraft.destinationUrl} onChange={e=>setBannerDraft(p=>({...p,destinationUrl:e.target.value}))} placeholder="https://www.logifyx.xyz/"/>
          </label>
          {bannerUploadError&&<p className="lx-banner-error" role="alert">{bannerUploadError}</p>}
          <button type="button" style={styles.button} disabled={bannerSaveBusy||bannerImageBusy||!bannerDraft.imageUrl} onClick={()=>void saveBanner()}>{bannerSaveBusy?'Saving…':'Save Banner'}</button>
        </div>
        <h3>Saved Banners</h3>
        {banners.length?banners.map(item=><article key={item.id} className="lx-banner-row"><img src={item.imageUrl} alt="Homepage banner"/><button type="button" style={{...styles.button,background:'#fff0f0',color:'#b42318'}} disabled={bannerSaveBusy} onClick={()=>void deleteBanner(item.id)}>Delete</button></article>):<div className="lx-admin-empty">No banners have been saved yet.</div>}
      </section>}
      {tab === 'catalogueAppearance' && admin && <StorefrontManagementCentre />}
      {tab === 'siteEditor' && admin && <SiteEditor />}
      {tab === 'storefront' && admin && <section style={styles.card}>
        <h2 style={{ marginTop: 0 }}>Storefront management</h2>
        <p style={{ color: '#778397' }}>Create new listings or edit an existing product. Drafts can stay hidden at ₦0 until you set a price. Publish only after confirming you can lawfully and reliably supply the product. Use a public HTTPS image link for the product image.</p>
        <div className="lx-admin-grid">
          <label>Product ID<input style={styles.input} value={editProduct.id === 'new' ? 'Assigned automatically on save' : editProduct.id} disabled={editProduct.id === 'new'} onChange={e => setEditProduct(p => ({ ...p, id: e.target.value }))} /></label>
          <label>Product name<input style={styles.input} value={editProduct.name} onChange={e => setEditProduct(p => ({ ...p, name: e.target.value }))} /></label>
          <label>Category<input style={styles.input} value={editProduct.category} onChange={e => setEditProduct(p => ({ ...p, category: e.target.value }))} /></label>
          <label>Price (₦)<input type="number" min="0" style={styles.input} value={editProduct.price} onChange={e => setEditProduct(p => ({ ...p, price: e.target.value }))} /></label>
          <label>Old price (₦)<input type="number" min="0" style={styles.input} value={editProduct.oldPrice} onChange={e => setEditProduct(p => ({ ...p, oldPrice: e.target.value }))} /></label>
          <label>Badge<input style={styles.input} value={editProduct.badge} onChange={e => setEditProduct(p => ({ ...p, badge: e.target.value }))} placeholder="Bestseller / New" /></label>
          <label>Duration / validity<input style={styles.input} value={editProduct.duration||''} onChange={e => setEditProduct(p => ({ ...p, duration: e.target.value }))} placeholder="e.g. 30 days, 3 months" /></label>
          <label>Warranty / support note<input style={styles.input} value={editProduct.warranty||''} onChange={e => setEditProduct(p => ({ ...p, warranty: e.target.value }))} placeholder="e.g. 7-day replacement warranty" /></label>
          <label>Product image<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" style={{ ...styles.input, padding: 9 }} disabled={imageBusy} onChange={e => void uploadProductImage(e.target.files?.[0])} /><small style={{ color: '#778397' }}>JPG, PNG, WEBP or GIF · maximum 5 MB</small></label>
          <label>Digital product file<input type="file" accept=".pdf,.zip,.txt,.epub,.docx,.xlsx,.pptx" style={{ ...styles.input, padding: 9 }} disabled={fileBusy} onChange={e => void uploadDigitalFile(e.target.files?.[0])} /><small style={{ color: '#778397' }}>PDF, ZIP, TXT, EPUB or Office document · maximum 10 MB</small>{digitalFileName && <small style={{ display: 'block', color: '#16804a' }}>Uploaded: {digitalFileName}</small>}</label>
          <label>Product tag<input style={styles.input} value={editProduct.tag} onChange={e => setEditProduct(p => ({ ...p, tag: e.target.value }))} /></label>
        </div>
        {editProduct.imageUrl && <img src={editProduct.imageUrl} alt="Product preview" style={{ display: 'block', width: 150, height: 110, objectFit: 'cover', borderRadius: 10, marginTop: 12 }} />}
        <label style={{ display: 'block', marginTop: 12 }}>Description<textarea style={{ ...styles.input, minHeight: 90 }} value={editProduct.description} onChange={e => setEditProduct(p => ({ ...p, description: e.target.value }))} /></label>
        <label style={{ display: 'inline-flex', gap: 8, margin: '14px 18px 14px 0' }}><input type="checkbox" checked={editProduct.published} onChange={e => setEditProduct(p => ({ ...p, published: e.target.checked }))} /> Published on marketplace</label>
        <label style={{ display: 'inline-flex', gap: 8, margin: '14px 0' }}><input type="checkbox" checked={editProduct.featured} onChange={e => setEditProduct(p => ({ ...p, featured: e.target.checked }))} /> Featured product</label>
        <button style={{ ...styles.button, display: 'block', marginBottom: 22 }} disabled={busy || imageBusy || fileBusy} onClick={() => void saveProduct()}><Plus size={15} /> Save product</button>
        <div style={{ borderTop: '1px solid #e5eaf0', marginTop: 26, paddingTop: 20 }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Bot color="#b58d47" /> Product Description Writer</h3>
          <p style={{ color: '#778397' }}>Fill in the product name and category above, then add factual details about what buyers receive. The built-in writing assistant creates a draft from the facts you provide. Review it before saving.</p>
          <label style={{ display: 'block', fontWeight: 700, fontSize: 13 }}>What is included? (facts only)<textarea style={{ ...styles.input, minHeight: 86 }} value={copyDetails} maxLength={1500} onChange={e => setCopyDetails(e.target.value)} placeholder="List the files, templates, formats or services actually included." /></label>
          <label style={{ display: 'block', marginTop: 10, fontWeight: 700, fontSize: 13 }}>Writing tone<select style={styles.input} value={copyTone} onChange={e => setCopyTone(e.target.value)}><option>Professional and persuasive</option><option>Luxury and premium</option><option>Friendly and simple</option><option>Bold and energetic</option></select></label>
          <button style={{ ...styles.button, marginTop: 12 }} disabled={aiBusy} onClick={() => void generateProductCopy()}><Bot size={15} /> {aiBusy ? 'Writing…' : 'Generate product description'}</button>
          {generatedCopy && <div className="lx-ai-answer"><b>Generated copy — review before saving</b><p style={{ whiteSpace: 'pre-wrap' }}>{generatedCopy}</p><button style={styles.button} onClick={() => { setEditProduct(p => ({ ...p, description: generatedCopy })); setMessage('Generated copy added to the product description field. Review it, then save the product.'); }}>Use as product description</button><button style={{ ...styles.button, marginLeft: 8, background: '#fff', color: '#14243a', border: '1px solid #d8e0e9' }} onClick={() => void copy(generatedCopy)}>Copy text</button></div>}
        </div>
        <h3>Existing products</h3>
        {managedProducts.map(product => <div key={product.id} className="lx-stock-list"><div><b>{product.name}</b><small>{product.category} · {Number(product.price) > 0 ? '₦' + Number(product.price).toLocaleString('en-NG') : 'Price not set'} · {product.published ? 'Published' : 'Draft / hidden'}</small><button style={{ ...styles.button, marginTop: 8 }} onClick={() => { setEditProduct({ id: String(product.id), name: product.name, category: product.category, price: String(product.price), description: product.description, imageUrl: product.imageUrl, oldPrice: String(product.oldPrice ?? ''), badge: product.badge ?? '', tag: product.tag ?? '', published: product.published, featured: product.featured }); setDigitalFilePath(''); setDigitalFileName(''); }}>Edit this product</button></div></div>)}
      </section>}
      {admin && tab === 'promos' && <section className="lx-admin-panel">
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}><div><h2 style={{margin:0}}>Promo Code Management</h2><p style={{color:'#64748b'}}>Create custom public codes, generate bulk codes, and review verified first-deposit claims.</p></div><button type="button" style={styles.button} onClick={()=>void loadPromoAdmin()}>Refresh</button></div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12,marginTop:18}}>
          <label>Reward (₦)<input style={styles.input} type="number" min="1" value={promoAdminReward} onChange={e=>setPromoAdminReward(e.target.value)}/></label>
          <label>Minimum deposit (₦)<input style={styles.input} type="number" min="0" value={promoAdminMinimum} onChange={e=>setPromoAdminMinimum(e.target.value)}/></label>
          <label>Usage limit (optional)<input style={styles.input} type="number" min="1" value={promoAdminLimit} onChange={e=>setPromoAdminLimit(e.target.value)} placeholder="Unlimited"/></label>
          <label>Expiry (optional)<input style={styles.input} type="datetime-local" value={promoAdminExpiry} onChange={e=>setPromoAdminExpiry(e.target.value)}/></label>
        </div>
        <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'end',marginTop:12}}>
          <label style={{flex:'1 1 220px'}}>Custom public code (optional)<input style={styles.input} maxLength={24} value={promoAdminCustom} onChange={e=>setPromoAdminCustom(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''))} placeholder="e.g. WELCOME3000"/></label>
          <button type="button" style={styles.button} disabled={promoAdminBusy} onClick={()=>void savePromoAdmin(false)}>Create custom / single code</button>
          <button type="button" style={{...styles.button,background:'#b58d47',color:'#102746'}} disabled={promoAdminBusy} onClick={()=>void savePersonalPromoDefaults()}>Save personal-code defaults</button>
          <label style={{width:120}}>Bulk quantity<input style={styles.input} type="number" min="1" max="500" value={promoAdminQuantity} onChange={e=>setPromoAdminQuantity(e.target.value)}/></label>
          <button type="button" style={styles.button} disabled={promoAdminBusy} onClick={()=>void savePromoAdmin(true)}>Generate bulk codes</button>
        </div>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:24,flexWrap:'wrap',gap:10}}><h3>Codes ({promoAdminCodes.length})</h3><button type="button" style={{...styles.button,background:'#b58d47',color:'#102746'}} onClick={exportPromoCodes}>Export CSV</button></div>
        {promoAdminBusy&&!promoAdminCodes.length?<p>Loading promo codes…</p>:promoAdminCodes.length?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,280px),1fr))',gap:12,marginTop:12}}>{promoAdminCodes.map(code=><article key={code.id} style={{minWidth:0,boxSizing:'border-box',padding:16,border:'1px solid #d9e0e8',borderRadius:12,background:'#fff',color:'#102746',boxShadow:'0 3px 12px rgba(16,39,70,.06)'}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,marginBottom:10}}><small style={{fontWeight:800,color:'#64748b',textTransform:'uppercase'}}>{code.codeType||'Promo code'}</small><span style={{fontSize:12,fontWeight:800,color:code.active?'#087443':'#a33'}}>{code.active?'ACTIVE':'INACTIVE'}</span></div><div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><code style={{display:'inline-block',maxWidth:'100%',boxSizing:'border-box',padding:'11px 12px',borderRadius:8,background:'#102746',color:'#fff',fontFamily:'ui-monospace,SFMono-Regular,Menlo,monospace',fontSize:'clamp(17px,4vw,22px)',fontWeight:900,letterSpacing:'.1em',lineHeight:1.4,overflowWrap:'anywhere',wordBreak:'break-word'}}>{code.code}</code><button type="button" title="Copy promo code" aria-label={`Copy promo code ${code.code}`} style={{...styles.button,padding:'9px 11px',display:'inline-flex',alignItems:'center',gap:6}} onClick={async()=>{try{await navigator.clipboard.writeText(String(code.code));setMessage('Promo code copied.');}catch{setMessage('Copy unavailable. Select the code and copy it manually.');}}}><Copy size={14}/> Copy</button></div><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginTop:14,fontSize:13}}><span>Reward<br/><b>{naira(code.rewardKobo)}</b></span><span>Minimum deposit<br/><b>{naira(code.minimumDepositKobo)}</b></span><span>Uses<br/><b>{code.usageCount||0}/{code.usageLimit??'Unlimited'}</b></span><span>Expires<br/><b>{code.expiresAt?new Date(code.expiresAt).toLocaleDateString():'Never'}</b></span></div><div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:14}}><button type="button" disabled={promoAdminBusy} style={{...styles.button,padding:'9px 12px'}} onClick={()=>void editPromoCode(code)}>Edit</button><button type="button" disabled={promoAdminBusy} style={{...styles.button,padding:'9px 12px',background:code.active?'#fff':'#087443',color:code.active?'#a33':'#fff',border:code.active?'1px solid #e3caca':'none'}} onClick={()=>void changePromoStatus(code.id,code.active?'deactivate':'activate')}>{code.active?'Deactivate':'Activate'}</button></div></article>)}</div>:<p style={{padding:16,borderRadius:10,background:'#f5f7fa',color:'#475467'}}>No promo codes have been created yet. Configure personal-code defaults or create a code above.</p>}
        <h3 style={{marginTop:28}}>Verified promo claims ({promoAdminClaims.length})</h3>
        <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:13}}><thead><tr>{['Code','Customer','Deposit','Reward','Date','Reference'].map(x=><th key={x} style={{textAlign:'left',padding:9,borderBottom:'1px solid #e5e7eb'}}>{x}</th>)}</tr></thead><tbody>{promoAdminClaims.map(claim=><tr key={claim.id}><td style={{padding:9}}>{claim.code}</td><td>{claim.email||claim.userId}</td><td>{naira(claim.depositAmountKobo)}</td><td>{naira(claim.rewardKobo)}</td><td>{claim.createdAt?new Date(claim.createdAt).toLocaleString():'—'}</td><td>{claim.depositReference}</td></tr>)}</tbody></table></div>
      </section>}
      {admin && tab === 'users' && <section className="lx-admin-panel">
        <h2>Users Management</h2><p>Complete customer directory from Appwrite, including account status and wallet balances.</p>
        <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'center',margin:'16px 0'}}>
          <input style={{...styles.input,maxWidth:360,marginTop:0}} value={userSearch} onChange={e=>setUserSearch(e.target.value)} placeholder="Search name, email or user ID"/>
          <button style={styles.button} disabled={busy} onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button>
          <span style={{color:'#64748b',fontSize:13}}>{appwriteUsers.filter(item=>(item.email+' '+item.name+' '+item.id).toLowerCase().includes(userSearch.trim().toLowerCase())).length} Appwrite users</span>
        </div>
        {appwriteUsers.filter(item=>(item.email+' '+item.name+' '+item.id).toLowerCase().includes(userSearch.trim().toLowerCase())).length ? <div style={{display:'grid',gap:12}}>
          {appwriteUsers.filter(item=>(item.email+' '+item.name+' '+item.id).toLowerCase().includes(userSearch.trim().toLowerCase())).map(customer=><article key={customer.id} style={{background:'#fff',border:'1px solid #e5eaf0',borderRadius:12,padding:15}}>
            <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',alignItems:'flex-start'}}>
              <div><b>{customer.name || 'Unnamed customer'}</b><div style={{color:'#64748b',fontSize:13,marginTop:4}}>{customer.email || 'No email'}</div><small style={{color:'#64748b'}}>ID: {customer.id}</small></div>
              <span style={{fontSize:12,fontWeight:700,color:customer.status?'#16804a':'#b42318'}}>{customer.status?'ACTIVE':'BANNED'}</span>
            </div>
            <div style={{display:'flex',gap:18,flexWrap:'wrap',margin:'12px 0',fontSize:13}}>
              <span>Available: <b>{naira(customer.walletBalanceKobo)}</b></span><span>Deposited: <b>{naira(customer.depositsKobo)}</b></span><span>Spent: <b>{naira(customer.spentKobo)}</b></span><span>Reserved: <b>{naira(customer.reservedKobo)}</b></span><span>Refunded: <b>{naira(customer.refundsKobo)}</b></span><span>Reconciliation: <b style={{color:customer.reconciliationStatus==='reconciled'?'#16804a':'#b42318'}}>{customer.reconciliationStatus==='reconciled'?'RECONCILED':'REVIEW · '+naira(customer.reconciliationDeltaKobo)}</b></span><span>Joined: {customer.registration?new Date(customer.registration).toLocaleDateString():'—'}</span><span>Last sign-in: {customer.lastSignIn?new Date(customer.lastSignIn).toLocaleDateString():'—'}</span>
            </div>
            <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
              <button disabled={busy} style={{...styles.button,padding:'9px 12px',background:customer.status?'#a33':'#16804a'}} onClick={()=>void manageAppwriteUser(customer.id,customer.status?'ban':'unban')}>{customer.status?'Ban account':'Unban account'}</button>
              <button disabled={busy} style={{...styles.button,padding:'9px 12px',background:'#b58d47',color:'#102746'}} onClick={()=>void manageAppwriteUser(customer.id,'wallet-adjust')}>Adjust wallet</button>
            </div>
          </article>)}
        </div> : <div className="lx-admin-empty">No Appwrite users match this search.</div>}
        <div className="lx-admin-notice" style={{marginTop:16}}>Wallet adjustments are recorded as ledger transactions. Use a positive Naira amount to credit and a negative amount to debit; every adjustment requires a reason.</div>
      </section>}
      {admin && tab === 'providerWallet' && <section style={{background:'#FFFFFF',color:'#333333',borderRadius:18,padding:'clamp(18px,3vw,28px)',maxWidth:900,margin:'0 auto',boxShadow:'0 8px 28px rgba(10,25,49,.06)'}}>
        <header style={{display:'grid',gap:9,marginBottom:20}}>
          <h2 style={{margin:0,maxWidth:440,color:'#0A1931',fontSize:'clamp(27px,4vw,34px)',lineHeight:1.12,fontWeight:900}}>Provider Wallet<br/>Management</h2>
          <p style={{margin:0,color:'#333333',lineHeight:1.6}}>Monitor both SMS provider wallets and fund each supplier directly through its official account.</p>
          <span style={{justifySelf:'start',background:'#FFF3CD',color:'#0A1931',borderRadius:999,padding:'8px 14px',fontWeight:800,fontSize:13}}>Server 1 · NGN | Server 2 · provider units</span>
        </header>
        <div style={{display:'grid',gridTemplateColumns:'1fr',gap:14}}>
          <article style={{background:'#0A1931',color:'#FFFFFF',border:'1px solid #0A1931',borderRadius:16,padding:22}}>
            <div style={{fontSize:12,letterSpacing:'.06em',fontWeight:800,color:'#D1D5DB'}}>CURRENT PROVIDER BALANCE</div>
            <div style={{fontSize:'clamp(30px,5vw,42px)',fontWeight:900,color:'#FFFFFF',margin:'13px 0 5px',overflowWrap:'anywhere'}}>{xclusiveBalance?.balance !== undefined && surePlugBalance?.balance !== undefined && xclusiveBalance.currency === 'NGN' && surePlugBalance.currency === 'NGN' ? 'NGN '+(Number(xclusiveBalance.balance)+Number(surePlugBalance.balance)).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2}) : (providerWalletBusy || surePlugBalanceBusy ? 'Connecting…' : (xclusiveBalance?.balance !== undefined && surePlugBalance?.balance !== undefined ? 'Total withheld · currency mismatch' : 'Balance not received'))}</div>
            <div style={{fontSize:12,color:'#D1D5DB'}}>NGN · Live read-only balance</div>
            <div style={{fontSize:12,color:'#FFFFFF',marginTop:11,lineHeight:1.6}}>Server 1: {xclusiveBalance?.balance !== undefined ? 'NGN '+Number(xclusiveBalance.balance).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2}) : 'Not received'} | Server 2: {surePlugBalance?.balance !== undefined ? 'Provider units '+Number(surePlugBalance.balance).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' (currency unconfirmed)' : 'Not received'} | Updated: {xclusiveBalance?.fetchedAt || surePlugBalance?.fetchedAt ? [xclusiveBalance?.fetchedAt ? 'Server 1 '+new Date(xclusiveBalance.fetchedAt).toLocaleString() : '', surePlugBalance?.fetchedAt ? 'Server 2 '+new Date(surePlugBalance.fetchedAt).toLocaleString() : ''].filter(Boolean).join(' · ') : 'Awaiting live response'}</div>
          </article>
          <article style={{background:'#FFFFFF',color:'#0A1931',border:'1px solid #E5E7EB',borderRadius:16,padding:22}}>
            <div style={{fontSize:12,letterSpacing:'.06em',fontWeight:800,color:'#0A1931'}}>SERVER 1 · XCLUSIVEPLUGS BALANCE</div>
            <div style={{fontSize:'clamp(30px,5vw,42px)',fontWeight:900,color:'#0A1931',margin:'13px 0 5px',overflowWrap:'anywhere'}}>{xclusiveBalance?.balance !== undefined ? 'NGN '+Number(xclusiveBalance.balance).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2}) : (providerWalletBusy ? 'Connecting…' : 'Balance not received')}</div>
            <div style={{fontSize:12,color:'#4B5563'}}>NGN · Live read-only balance</div>
            <p style={{fontSize:14,lineHeight:1.6,color:'#333333',margin:'12px 0 0'}}>Complete deposits directly with XclusivePlugs. LogifyX does not collect or hold provider funding payments.</p>
            {providerWalletError && <button type="button" onClick={()=>void loadProviderWallet()} style={{marginTop:12,border:0,borderRadius:8,padding:'8px 12px',background:'#FACC15',color:'#0A1931',fontWeight:800}}>Tap to Retry</button>}
          </article>
          <article style={{background:'#FFF8E1',borderRadius:16,padding:18,position:'relative',display:'flow-root',isolation:'isolate'}}>
            <a href="https://app.xclusiveplugs.com/wallet" target="_blank" rel="noopener noreferrer" style={{display:'flex',alignItems:'center',justifyContent:'center',width:'100%',boxSizing:'border-box',padding:14,borderRadius:10,background:'#22A55B',color:'#FFFFFF',fontWeight:900,textDecoration:'none'}}>Fund Server 1 →</a>
          </article>
          <article style={{background:'#FFFFFF',color:'#0A1931',border:'1px solid #E5E7EB',borderRadius:16,padding:22}}>
            <div style={{fontSize:12,letterSpacing:'.06em',fontWeight:800,color:'#0A1931'}}>SERVER 2 · SUREPLUGLOGS BALANCE</div>
            <div style={{fontSize:'clamp(30px,5vw,42px)',fontWeight:900,color:'#0A1931',margin:'13px 0 5px',overflowWrap:'anywhere'}}>{surePlugBalance?.balance !== undefined ? (surePlugBalance.currencyVerified && surePlugBalance.currency ? surePlugBalance.currency+' ' : 'Provider units ')+Number(surePlugBalance.balance).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}) : (surePlugBalanceBusy ? 'Connecting…' : 'Balance not received')}</div>
            <div style={{fontSize:12,color:'#4B5563'}}>{surePlugBalance?.currencyVerified && surePlugBalance?.currency ? surePlugBalance.currency+' · Live read-only balance' : 'Currency not confirmed by provider · Live read-only amount'}</div>
            <p style={{fontSize:14,lineHeight:1.6,color:'#333333',margin:'12px 0 0'}}>Complete deposits directly with SurePlugLogs. LogifyX does not collect or hold provider funding payments.</p>
            {surePlugBalanceError && <button type="button" onClick={()=>void loadSurePlugBalance()} style={{marginTop:12,border:0,borderRadius:8,padding:'8px 12px',background:'#FACC15',color:'#0A1931',fontWeight:800}}>Tap to Retry</button>}
          </article>
          <article style={{background:'#FFF8E1',borderRadius:16,padding:18,position:'relative',display:'flow-root',isolation:'isolate'}}>
            <a href="https://surepluglogs.com/" target="_blank" rel="noopener noreferrer" style={{display:'flex',alignItems:'center',justifyContent:'center',width:'100%',boxSizing:'border-box',padding:14,borderRadius:10,background:'#22A55B',color:'#FFFFFF',fontWeight:900,textDecoration:'none'}}>Fund Server 2 →</a>
          </article>
          <article style={{background:'#FFFFFF',color:'#0A1931',border:'1px solid #D4AF37',borderRadius:16,padding:22}}>
            <div style={{fontSize:12,letterSpacing:'.06em',fontWeight:800,color:'#0A1931'}}>eSIMTRADE · eSIM SUPPLIER WALLET</div>
            <div style={{fontSize:'clamp(30px,5vw,42px)',fontWeight:900,color:'#0A1931',margin:'13px 0 5px',overflowWrap:'anywhere'}}>{esimTradeBalance ? '$'+Number(esimTradeBalance.balance).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}) : (esimTradeBalanceBusy ? 'Connecting…' : 'Balance not received')}</div>
            <div style={{fontSize:12,color:'#4B5563'}}>USD · Live read-only supplier balance</div>
            <p style={{fontSize:14,lineHeight:1.6,color:'#333333',margin:'12px 0 0'}}>eSIMTrade orders are paid from this prepaid USD wallet. Top up directly with the supplier; LogifyX does not collect or hold these funds.</p>
            {esimTradeBalanceError && <div style={{marginTop:10,color:'#9B2C2C',fontSize:13}}>{esimTradeBalanceError}</div>}
            <div style={{display:'flex',gap:9,flexWrap:'wrap',marginTop:14}}>
              <button type="button" disabled={esimTradeBalanceBusy} onClick={()=>void loadEsimTradeBalance()} style={{...styles.button,background:'#FACC15',color:'#0A1931'}}><RefreshCw size={15}/>{esimTradeBalanceBusy?'Refreshing…':'Refresh eSIMTrade balance'}</button>
              <a href="https://esimtrade.com/" target="_blank" rel="noopener noreferrer" style={{display:'inline-flex',alignItems:'center',justifyContent:'center',padding:'12px 16px',borderRadius:9,background:'#0A1931',color:'#FFFFFF',fontWeight:800,textDecoration:'none'}}>Open eSIMTrade account ↗</a>
            </div>
            <small style={{display:'block',marginTop:10,color:'#6B7280'}}>Sign in to the official eSIMTrade account to access wallet funding and transaction records. The direct wallet funding URL is not exposed in the public supplier documentation.</small>
          </article>
        </div>
        <div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:16}}>
          <button type="button" disabled={providerWalletBusy} onClick={()=>void loadProviderWallet()} style={{...styles.button,background:'#FACC15',color:'#0A1931'}}><RefreshCw size={15}/> {providerWalletBusy?'Refreshing Server 1…':'Refresh Server 1'}</button>
          <button type="button" disabled={surePlugBalanceBusy} onClick={()=>void loadSurePlugBalance()} style={{...styles.button,background:'#FACC15',color:'#0A1931'}}><RefreshCw size={15}/> {surePlugBalanceBusy?'Refreshing Server 2…':'Refresh Server 2'}</button>
        </div>
      </section>}
      {admin && tab === 'sms' && <section className="lx-admin-panel">
        <h2>SMS Panel Control</h2><p>XclusivePlugs live SMS catalogue and provider balance. Requests are read-only.</p>
        <div className="lx-admin-notice">Connected provider: XclusivePlugs. Number purchases, OTP polling and cancellations remain disabled until customer payment handling, order persistence, expiry and refund reconciliation are implemented and tested. Catalogue checks do not spend provider funds.</div>
        <div style={{margin:'14px 0',padding:16,border:'1px solid #dbe4ef',borderRadius:12,background:'#f8fafc'}}>
          <h3 style={{marginTop:0}}>Server 2 · SurePlugLogs (read-only setup check)</h3>
          <p style={{fontSize:13,color:'#64748b'}}>Checks account, provider balance, country list and full service catalogue using admin-only requests. These checks do not buy numbers, change activation status or debit customer wallets.</p>
          <div className="lx-admin-notice">Server 2 remains disabled for customers. Provider response formats and price currency still need confirmation before fulfilment can be enabled.</div>
          <button type="button" style={{...styles.button,marginTop:12}} disabled={surePlugBusy} onClick={()=>void loadSurePlugDiagnostics()}><RefreshCw size={15}/>{surePlugBusy?' Checking SurePlugLogs…':'Run read-only Server 2 checks'}</button>
          {surePlugError && <div className="lx-admin-notice" role="alert" style={{marginTop:10}}>{surePlugError}</div>}
          {surePlugDiagnostics && <div style={{display:'grid',gap:12,marginTop:14}}>
            {Object.entries(surePlugDiagnostics).map(([name,result])=><details key={name} style={{background:'#fff',border:'1px solid #e2e8f0',borderRadius:9,padding:10}}>
              <summary style={{cursor:'pointer',fontWeight:700,textTransform:'capitalize'}}>{name} · {(result as any)?.ok ? 'response received' : 'request failed'}</summary>
              <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:12,maxHeight:280,overflow:'auto',marginTop:10}}>{JSON.stringify((result as any)?.ok ? (result as any).data : {error:(result as any)?.error},null,2)}</pre>
            </details>)}
          </div>}
        </div>
        <div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap',margin:'16px 0'}}>
          <button style={styles.button} disabled={smsBusy} onClick={()=>void loadSmsPanel(smsCountry)}><RefreshCw size={15}/>{smsBusy?' Loading…':' Refresh SMS data'}</button>
          <span style={{fontSize:13,color:'#64748b'}}>Provider: XclusivePlugs · NGN</span>
        </div>
        {smsError && <div className="lx-admin-notice" role="alert">{smsError}</div>}
        <h3>Provider wallet balance</h3>
        <div className="lx-admin-empty">{xclusiveBalance?.balance !== undefined ? '₦'+Number(xclusiveBalance.balance).toLocaleString('en-NG')+' '+(xclusiveBalance.currency || 'NGN') : (providerWalletError || 'Tap Refresh to load your live provider balance.')}</div>
        <h3>Available countries</h3>
        <label style={{display:'block',maxWidth:420}}>Choose a country to inspect services
          <select style={styles.input} value={smsCountry} onChange={e=>{setSmsCountry(e.target.value); if(e.target.value) void loadSmsPanel(e.target.value); else setSmsServices(null);}}>
            <option value="">Select country</option>
            {smsCountries.map((item,index)=>{ const id=String(item.id ?? ''); const label=String(item.name ?? id); return id ? <option key={id} value={id}>{label} (+{item.calling_code ?? ''})</option> : null; })}
          </select>
        </label>
        <div style={{fontSize:13,color:'#64748b',margin:'8px 0'}}>Countries returned: {smsCountries.length}</div>
        <h3>Services {smsCountry ? 'for selected country' : ''}</h3>
        {Array.isArray(smsServices) && smsServices.length ? <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:13}}><thead><tr><th align="left">Service</th><th align="left">Price</th><th align="left">Available</th><th align="left">Success</th></tr></thead><tbody>{smsServices.map((item:any)=><tr key={item.service_id}><td>{item.service_name}</td><td>₦{Number(item.price).toLocaleString('en-NG')}</td><td>{item.available_quantity ?? '—'}</td><td>{item.success_rate ?? '—'}{item.success_rate != null ? '%' : ''}</td></tr>)}</tbody></table></div> : <div className="lx-admin-empty">{smsCountry ? 'No services returned for this country.' : 'Select a country to load services.'}</div>}
        <h3>LogifyX customer Buy Numbers cancellation queue</h3>
        <p>These are customer wallet orders, not just supplier-side order history. Cancellation refunds are made only after XclusivePlugs confirms cancellation and no SMS code has been received.</p>
        <button type="button" style={{...styles.button,marginBottom:10}} disabled={adminSmsQueueBusy} onClick={async()=>{setAdminSmsQueueBusy(true);try{const result=await api.get('/api/admin/numbers/cancel');setAdminSmsQueue(Array.isArray(result.data?.orders)?result.data.orders:[]);setProviderOrdersError('');}catch(error){setProviderOrdersError(error instanceof Error?error.message:'Customer Buy Numbers queue could not be loaded.');}finally{setAdminSmsQueueBusy(false);}}}><RefreshCw size={15}/>{adminSmsQueueBusy?' Loading customer orders…':'Refresh customer cancellation queue'}</button>
        {adminSmsQueue.length? <div style={{display:'grid',gap:10,marginBottom:18}}>{adminSmsQueue.map((order:any)=><article key={order.id} style={{border:'1px solid #e5eaf0',borderRadius:10,padding:12}}>
          <b>{order.serviceName||'Buy Numbers order'}</b><div style={{fontSize:13,marginTop:5}}>Customer order: {order.id} · Customer ID: {order.userId}</div>
          <div style={{fontSize:13}}>Supplier reference: {order.providerOrderId||'—'} · Country: {order.country||'—'}</div>
          <div style={{fontSize:13}}>Reserved: {naira(order.amountKobo)} · Status: {String(order.status).toUpperCase()}</div>
          <small style={{color:'#64748b'}}>Created: {order.createdAt?new Date(order.createdAt).toLocaleString():'—'}</small>
          <button type="button" disabled={!!adminSmsCancelBusy} style={{...styles.button,background:'#fff',color:'#a33',border:'1px solid #e3caca',marginTop:9}} onClick={async()=>{if(!window.confirm('Request supplier cancellation for this customer order? The customer will be refunded only if XclusivePlugs confirms cancellation and no SMS code has been received.'))return;setAdminSmsCancelBusy(order.id);try{const result=await api.post('/api/admin/numbers/cancel',{orderId:order.id});setMessage(result.data?.message||'Cancellation status updated.');const refreshed=await api.get('/api/admin/numbers/cancel');setAdminSmsQueue(Array.isArray(refreshed.data?.orders)?refreshed.data.orders:[]);}catch(error){setMessage(error instanceof Error?error.message:'Cancellation could not be confirmed. Customer funds remain protected.');}finally{setAdminSmsCancelBusy('');}}}>{adminSmsCancelBusy===order.id?'Submitting…':'Request cancellation'}</button>{order.adminCancelRequestedAt&&<button type="button" disabled={!!adminSmsCancelBusy} style={{...styles.button,background:'#fff',color:'#0A1931',border:'1px solid #dbe2ea',marginTop:8}} onClick={async()=>{setAdminSmsCancelBusy(order.id);try{const result=await api.post('/api/admin/numbers/cancel',{orderId:order.id,action:'check'});setMessage(result.data?.message||'Supplier status checked.');const refreshed=await api.get('/api/admin/numbers/cancel');setAdminSmsQueue(Array.isArray(refreshed.data?.orders)?refreshed.data.orders:[]);}catch(error){setMessage(error instanceof Error?error.message:'Supplier status could not be checked. Customer funds remain protected.');}finally{setAdminSmsCancelBusy('');}}}>{adminSmsCancelBusy===order.id?'Checking…':'Check supplier status'}</button>}
        </article>)}</div>:<div className="lx-admin-empty">{adminSmsQueueBusy?'Loading customer orders…':'No pending customer Buy Numbers orders loaded. Refresh the queue to check.'}</div>}
        <h3>Provider SMS order history</h3>{providerOrderDetailBusy && <div className="lx-admin-notice" role="status">Loading order details…</div>}{providerOrderDetailError && <div className="lx-admin-notice" role="alert">{providerOrderDetailError}</div>}{providerOrderDetail && <article className="lx-admin-notice" style={{margin:'12px 0'}}><b>{providerOrderDetail.kind?.toUpperCase()} order details · {providerOrderDetail.order_id}</b><div style={{marginTop:6,fontSize:13}}>Service: {providerOrderDetail.service_name || '—'}</div>{providerOrderDetail.country_name && <div style={{fontSize:13}}>Country: {providerOrderDetail.country_name}</div>}{providerOrderDetail.category && <div style={{fontSize:13}}>Category: {providerOrderDetail.category}</div>}{providerOrderDetail.quantity != null && <div style={{fontSize:13}}>Quantity: {providerOrderDetail.quantity}</div>}<div style={{fontSize:13}}>Supplier status: {String(providerOrderDetail.status ?? 'unknown').replaceAll('_',' ').toUpperCase()}</div>{providerOrderDetail.localStatus && <div style={{fontSize:13}}>LogifyX wallet status: {String(providerOrderDetail.localStatus).toUpperCase()}</div>}{providerOrderDetail.customerOrderId && <div style={{fontSize:13}}>Customer order reference: {providerOrderDetail.customerOrderId}</div>}{providerOrderDetail.customerId && <div style={{fontSize:13}}>Customer ID: {providerOrderDetail.customerId}</div>}{providerOrderDetail.time_left != null && <div style={{fontSize:13}}>Time left: {providerOrderDetail.time_left}</div>}{providerOrderDetail.start_count != null && <div style={{fontSize:13}}>Start count: {providerOrderDetail.start_count}</div>}{providerOrderDetail.remains != null && <div style={{fontSize:13}}>Remaining: {providerOrderDetail.remains}</div>}<div style={{fontSize:13}}>Supplier refunded: {providerOrderDetail.refunded ? 'Yes' : 'No'}</div><div style={{fontSize:13}}>Customer refund status: {providerOrderDetail.localStatus === 'refunded' || providerOrderDetail.localStatus === 'released' ? 'Already credited' : providerOrderDetail.customerRefundAvailable ? 'Eligible after supplier confirmation' : 'Not currently eligible'}</div><div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:10}}>{!['cancelled','canceled','refunded','expired'].includes(String(providerOrderDetail.status||'').toLowerCase()) && <button type="button" disabled={providerOrderActionBusy} style={{...styles.button,background:'#fff',color:'#9b2c2c',border:'1px solid #e3caca'}} onClick={()=>void runProviderOrderAction('cancel')}>{providerOrderActionBusy?'Processing…':'Request cancel & refund'}</button>}{providerOrderDetail.customerRefundAvailable && <button type="button" disabled={providerOrderActionBusy} style={styles.button} onClick={()=>void runProviderOrderAction('refund')}>{providerOrderActionBusy?'Processing…':'Process confirmed refund'}</button>}<button type="button" style={{...styles.button,background:'#fff',color:'#0A1931',border:'1px solid #dbe2ea'}} onClick={()=>setProviderOrderDetail(null)}>Close details</button></div></article>}<button style={{...styles.button,marginBottom:10}} disabled={providerOrdersBusy} onClick={()=>void loadProviderOrders()}><RefreshCw size={15}/>{providerOrdersBusy?' Loading orders…':' Refresh order history'}</button>{providerOrdersError && <div className="lx-admin-notice" role="alert">{providerOrdersError}</div>}{surePlugOrders.length > 0 && <><h4>SurePlugLogs Server 2 customer orders</h4><div style={{display:'grid',gap:10}}>{surePlugOrders.map((order:any)=><article key={String(order.localOrderId)} style={{border:'1px solid #e5eaf0',borderRadius:10,padding:12}}><b>Activation {order.order_id}</b><div style={{fontSize:13,color:'#64748b',marginTop:5}}>{order.serviceName||'SMS service'} · {order.countryName||'Country unavailable'}</div><div style={{fontSize:13,marginTop:5}}>LogifyX status: <b>{String(order.localStatus||'unknown').toUpperCase()}</b> · ₦{(Number(order.amountKobo||0)/100).toLocaleString('en-NG')}</div><small style={{color:'#64748b'}}>Customer ID: {order.customerId} · {order.createdAt?new Date(order.createdAt).toLocaleString():''}</small><button type='button' style={{...styles.button,padding:'5px 9px',fontSize:12,marginTop:8}} onClick={()=>void loadProviderOrderDetail('sms',String(order.order_id),'surepluglogs')}>View details</button></article>)}</div></>}
{providerOrders.sms.length ? <div style={{display:'grid',gap:10}}>{providerOrders.sms.map((order:any)=><article key={String(order.order_id)} style={{border:'1px solid #e5eaf0',borderRadius:10,padding:12}}><b>Order {order.order_id ?? '—'}</b> <button type="button" style={{...styles.button,padding:'5px 9px',fontSize:12,marginLeft:8}} onClick={()=>void loadProviderOrderDetail('sms',String(order.order_id))}>View details</button><div style={{fontSize:13,color:'#64748b',marginTop:5}}>{order.service_name ?? 'SMS service'} · {order.country_name ?? 'Country unavailable'}</div><div style={{fontSize:13,marginTop:5}}>Status: <b>{String(order.status ?? 'unknown').replaceAll('_',' ').toUpperCase()}</b> · {order.currency === 'NGN' ? '₦' : ''}{Number(order.price ?? 0).toLocaleString('en-NG')}</div><small style={{color:'#64748b'}}>{order.created_at ? new Date(order.created_at).toLocaleString() : ''} {order.refunded ? '· Refunded' : ''}</small></article>)}</div> : <div className="lx-admin-empty">{providerOrdersBusy?'Loading provider orders…':providerOrdersError?'Order history unavailable.': 'No SMS provider orders returned.'}</div>}<div className="lx-admin-notice" style={{marginTop:12}}>Phone numbers and OTP codes are intentionally excluded. Customer number purchases and OTP retrieval remain disabled.</div>
      </section>}
      {admin && tab === 'smm' && <section className="lx-admin-panel">
        <h2>SMM Panel Control</h2><p>XclusivePlugs live social boosting catalogue with supplier prices in Naira.</p>
        <div className="lx-admin-notice">Catalogue and rates are read-only. Customer order placement remains disabled until LogifyX implements wallet reservation, idempotent checkout, order status reconciliation, cancellation and one-time refunds. No provider funds are spent by this catalogue view.</div>
        <div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap',margin:'16px 0'}}>
          <button style={styles.button} disabled={smmBusy} onClick={()=>void loadSmmPanel(smmCategory)}><RefreshCw size={15}/>{smmBusy?' Loading…':' Refresh SMM catalogue'}</button>
          <span style={{fontSize:13,color:'#64748b'}}>Provider wallet: {xclusiveBalance?.balance !== undefined ? '₦'+Number(xclusiveBalance.balance).toLocaleString('en-NG') : 'not loaded'}</span>
        </div>
        {smmError && <div className="lx-admin-notice" role="alert">{smmError}</div>}
        <label style={{display:'block',maxWidth:420}}>Filter by category
          <select style={styles.input} value={smmCategory} onChange={e=>{setSmmCategory(e.target.value);void loadSmmPanel(e.target.value);}}>
            <option value="">All categories</option>{smmCategories.map((item,index)=>{const name=String(item.name ?? '');return name?<option key={name+index} value={name}>{name}</option>:null;})}
          </select>
        </label>
        <div style={{fontSize:13,color:'#64748b',margin:'10px 0'}}>Categories: {smmCategories.length} · Services: {smmServices.length}</div>
        {smmServices.length ? <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:13}}><thead><tr><th align="left">Service</th><th align="left">Type</th><th align="left">Rate / 1,000</th><th align="left">Min–max</th><th align="left">Refill</th></tr></thead><tbody>{smmServices.map((item:any)=><tr key={item.service_id}><td>{item.service_name}<small style={{display:'block',color:'#64748b'}}>ID: {item.service_id}</small></td><td>{item.type}</td><td>₦{Number(item.rate_per_1000).toLocaleString('en-NG')}</td><td>{item.min}–{item.max}</td><td>{item.refill ? 'Yes' : 'No'}</td></tr>)}</tbody></table></div> : <div className="lx-admin-empty">No services returned yet. Refresh to load the catalogue.</div>}
        <h3>Provider SMM order history</h3>{providerOrderDetailBusy && <div className="lx-admin-notice" role="status">Loading order details…</div>}{providerOrderDetailError && <div className="lx-admin-notice" role="alert">{providerOrderDetailError}</div>}{providerOrderDetail && <article className="lx-admin-notice" style={{margin:'12px 0'}}><b>{providerOrderDetail.kind?.toUpperCase()} order details · {providerOrderDetail.order_id}</b><div style={{marginTop:6,fontSize:13}}>Service: {providerOrderDetail.service_name || '—'}</div>{providerOrderDetail.country_name && <div style={{fontSize:13}}>Country: {providerOrderDetail.country_name}</div>}{providerOrderDetail.category && <div style={{fontSize:13}}>Category: {providerOrderDetail.category}</div>}{providerOrderDetail.quantity != null && <div style={{fontSize:13}}>Quantity: {providerOrderDetail.quantity}</div>}<div style={{fontSize:13}}>Supplier status: {String(providerOrderDetail.status ?? 'unknown').replaceAll('_',' ').toUpperCase()}</div>{providerOrderDetail.localStatus && <div style={{fontSize:13}}>LogifyX wallet status: {String(providerOrderDetail.localStatus).toUpperCase()}</div>}{providerOrderDetail.customerOrderId && <div style={{fontSize:13}}>Customer order reference: {providerOrderDetail.customerOrderId}</div>}{providerOrderDetail.customerId && <div style={{fontSize:13}}>Customer ID: {providerOrderDetail.customerId}</div>}{providerOrderDetail.time_left != null && <div style={{fontSize:13}}>Time left: {providerOrderDetail.time_left}</div>}{providerOrderDetail.start_count != null && <div style={{fontSize:13}}>Start count: {providerOrderDetail.start_count}</div>}{providerOrderDetail.remains != null && <div style={{fontSize:13}}>Remaining: {providerOrderDetail.remains}</div>}<div style={{fontSize:13}}>Supplier refunded: {providerOrderDetail.refunded ? 'Yes' : 'No'}</div><div style={{fontSize:13}}>Customer refund status: {providerOrderDetail.localStatus === 'refunded' || providerOrderDetail.localStatus === 'released' ? 'Already credited' : providerOrderDetail.customerRefundAvailable ? 'Eligible after supplier confirmation' : 'Not currently eligible'}</div><div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:10}}>{!['cancelled','canceled','refunded','expired'].includes(String(providerOrderDetail.status||'').toLowerCase()) && <button type="button" disabled={providerOrderActionBusy} style={{...styles.button,background:'#fff',color:'#9b2c2c',border:'1px solid #e3caca'}} onClick={()=>void runProviderOrderAction('cancel')}>{providerOrderActionBusy?'Processing…':'Request cancel & refund'}</button>}{providerOrderDetail.customerRefundAvailable && <button type="button" disabled={providerOrderActionBusy} style={styles.button} onClick={()=>void runProviderOrderAction('refund')}>{providerOrderActionBusy?'Processing…':'Process confirmed refund'}</button>}<button type="button" style={{...styles.button,background:'#fff',color:'#0A1931',border:'1px solid #dbe2ea'}} onClick={()=>setProviderOrderDetail(null)}>Close details</button></div></article>}<button style={{...styles.button,marginBottom:10}} disabled={providerOrdersBusy} onClick={()=>void loadProviderOrders()}><RefreshCw size={15}/>{providerOrdersBusy?' Loading orders…':' Refresh order history'}</button>{providerOrdersError && <div className="lx-admin-notice" role="alert">{providerOrdersError}</div>}{providerOrders.smm.length ? <div style={{display:'grid',gap:10}}>{providerOrders.smm.map((order:any)=><article key={String(order.order_id)} style={{border:'1px solid #e5eaf0',borderRadius:10,padding:12}}><b>Order {order.order_id ?? '—'}</b> <button type="button" style={{...styles.button,padding:'5px 9px',fontSize:12,marginLeft:8}} onClick={()=>void loadProviderOrderDetail('smm',String(order.order_id))}>View details</button><div style={{fontSize:13,color:'#64748b',marginTop:5}}>{order.service_name ?? 'SMM service'} · {order.category ?? 'Category unavailable'}</div><div style={{fontSize:13,marginTop:5}}>Status: <b>{String(order.status ?? 'unknown').replaceAll('_',' ').toUpperCase()}</b> · Quantity: {order.quantity ?? '—'} · ₦{Number(order.price ?? 0).toLocaleString('en-NG')}</div><small style={{color:'#64748b'}}>{order.created_at ? new Date(order.created_at).toLocaleString() : ''} {order.refunded ? '· Refunded' : ''}</small></article>)}</div> : <div className="lx-admin-empty">{providerOrdersBusy?'Loading provider orders…':providerOrdersError?'Order history unavailable.':'No SMM provider orders returned.'}</div>}<div className="lx-admin-notice" style={{marginTop:12}}>This is supplier order history only. LogifyX customer checkout and retail pricing remain disabled pending payment and refund safeguards.</div>
      </section>}
      {admin && tab === 'logsPrice' && <section className="lx-admin-panel">
        <h2>Logs Control · Price Controls</h2>
        {priceBusy && <div className="lx-admin-notice" role="status">Loading your saved pricing settings…</div>}
        {priceError && <div className="lx-admin-notice" role="alert">Price controls could not be loaded: {priceError} <button type="button" style={{...styles.button,marginLeft:8}} onClick={()=>void loadPriceControls()}>Try again</button></div>}
        <p>Admin-only retail pricing. Supplier cost is private; customers only receive the approved selling price.</p>
        <div className="lx-admin-notice">Only reviewed, permitted digital services can be approved. Social-media account credentials, account access and login products are not eligible for listing or delivery.</div>
        <div style={{...styles.card,marginTop:16,border:'1px solid #e4eaf1'}}>
          <h3 style={{marginTop:0}}>eSIM pricing configuration</h3>
          <p>Customer prices are calculated in Naira using the live USD/NGN reference rate plus the margin you configure here. No default margin is assumed; eSIM customer pricing remains unavailable until a margin is saved.</p>
          <div className="lx-admin-notice">Live rate source: ExchangeRate-API reference feed (mid-market reference, not a guaranteed bank or parallel-market execution quote). You can enter a manual rate below at any time.</div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:14,marginTop:14}}>
            <label>Profit margin (%)<input style={styles.input} type="number" min="0" max="99.99" step="0.01" placeholder="Enter margin" value={esimMarginDraft} onChange={e=>setEsimMarginDraft(e.target.value)}/></label>
            <label>Manual USD/NGN override (optional)<input style={styles.input} type="number" min="0.01" step="0.01" placeholder="Leave blank to use live rate" value={esimRateOverrideDraft} onChange={e=>setEsimRateOverrideDraft(e.target.value)}/></label>
          </div>
          <div style={{display:'flex',gap:12,flexWrap:'wrap',alignItems:'center',marginTop:12}}>
            <strong>Current rate: {esimPricing?.exchangeRateNgnPerUsd ? '₦'+Number(esimPricing.exchangeRateNgnPerUsd).toLocaleString('en-NG',{maximumFractionDigits:2})+' / USD' : 'Unavailable'}</strong>
            <span style={{fontSize:12,color:'#64748b'}}>Mode: {esimPricing?.exchangeRateMode==='manual_override'?'Manual override':'Live reference'}</span>
            <button type="button" style={{...styles.button,background:'#64748b'}} disabled={esimPricingBusy} onClick={()=>void loadEsimPricing()}><RefreshCw size={14}/> Refresh rate</button>
            <button type="button" style={{...styles.button,background:'#b58d47',color:'#102746'}} disabled={esimPricingBusy} onClick={()=>void saveEsimPricing()}>Save eSIM pricing</button>
          </div>
          {esimPricing?.liveRateError&&<small style={{display:'block',color:'#a33',marginTop:8}}>Live rate unavailable: {esimPricing.liveRateError}. A valid manual override is required before pricing can be calculated.</small>}
          {esimPricing?.exchangeRateUpdatedAt&&<small style={{display:'block',color:'#64748b',marginTop:6}}>Rate timestamp: {esimPricing.exchangeRateUpdatedAt}</small>}
          <small style={{display:'block',marginTop:8,color:'#64748b'}}>No guessed rate or profit margin is stored. Leaving the override blank uses the live reference rate; entering a number switches to your manual rate. Save a margin before customer eSIM pricing can be enabled.</small>
        </div>
        <div style={{padding:16,border:'1px solid #e5eaf0',borderRadius:12,margin:'14px 0',background:'#f8fafc'}}><h3 style={{margin:'0 0 6px'}}>Buy Numbers &amp; Temporary SMS profit margin</h3><p style={{margin:'0 0 10px',color:'#64748b',fontSize:13}}>Set the margin as a percentage of the final selling price. The customer price is calculated from the live supplier cost and this setting. No default margin is assumed.</p><div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}><label htmlFor="numbers-margin">Profit margin (%)</label><input id="numbers-margin" type="number" min="0" max="99.99" step="0.01" value={numbersMarginDraft} onChange={e=>setNumbersMarginDraft(e.target.value)} placeholder="Enter margin" style={{...styles.input,width:150,margin:0}}/><button type="button" style={{...styles.button,background:'#b58d47',color:'#102746'}} disabled={priceBusy||numbersMarginDraft.trim()===''||!Number.isFinite(Number(numbersMarginDraft))||Number(numbersMarginDraft)<0||Number(numbersMarginDraft)>99.99} onClick={async()=>{setPriceBusy(true);try{await api.post('/api/admin/price-controls',{scope:'numbers_margin',marginPercent:Number(numbersMarginDraft)});setMessage('Buy Numbers and Temporary SMS profit margin saved.');await loadPriceControls();}catch(e){setMessage(e instanceof Error?e.message:'Margin could not be saved.');}finally{setPriceBusy(false);}}}>Save margin</button></div>{numbersMarginDraft===''&&<small style={{display:'block',marginTop:8,color:'#a33'}}>Set and save a margin before number prices and purchases can be enabled.</small>}</div>
        <div style={{padding:16,border:'1px solid #e5eaf0',borderRadius:12,margin:'14px 0',background:'#f8fafc'}}><h3 style={{margin:'0 0 6px'}}>Boost Socials profit margin</h3><p style={{margin:'0 0 10px',color:'#64748b',fontSize:13}}>Set the profit margin applied to live supplier cost for Boost Socials. No default margin is assumed.</p><div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}><label htmlFor="boost-margin">Profit margin (%)</label><input id="boost-margin" type="number" min="0" max="99.99" step="0.01" value={boostMarginDraft} onChange={e=>setBoostMarginDraft(e.target.value)} placeholder="Enter margin" style={{...styles.input,width:150,margin:0}}/><button type="button" style={{...styles.button,background:'#b58d47',color:'#102746'}} disabled={priceBusy||boostMarginDraft.trim()===''||!Number.isFinite(Number(boostMarginDraft))||Number(boostMarginDraft)<0||Number(boostMarginDraft)>99.99} onClick={async()=>{setPriceBusy(true);try{await api.post('/api/admin/price-controls',{scope:'boost_margin',marginPercent:Number(boostMarginDraft)});setMessage('Boost Socials profit margin saved.');await loadPriceControls();}catch(e){setMessage(e instanceof Error?e.message:'Margin could not be saved.');}finally{setPriceBusy(false);}}}>Save margin</button></div>{boostMarginDraft===''&&<small style={{display:'block',marginTop:8,color:'#a33'}}>Set and save a margin before Boost Socials prices and purchases can be enabled.</small>}</div>
        <div style={{padding:16,border:'1px solid #e5eaf0',borderRadius:12,margin:'14px 0',background:'#f8fafc'}}><h3 style={{margin:'0 0 6px'}}>Social Logs profit markup</h3><p style={{margin:'0 0 10px',color:'#64748b',fontSize:13}}>Set the markup added to verified supplier cost. The existing approved 35% setting is prefilled; change it here whenever needed. Customer prices and wallet charges use the saved setting.</p><div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}><label htmlFor="logs-margin">Markup (%)</label><input id="logs-margin" type="number" min="0" max="500" step="0.01" value={logsMarginDraft} onChange={e=>setLogsMarginDraft(e.target.value)} placeholder="Enter markup" style={{...styles.input,width:150,margin:0}}/><button type="button" style={{...styles.button,background:'#b58d47',color:'#102746'}} disabled={priceBusy||logsMarginDraft.trim()===''||!Number.isFinite(Number(logsMarginDraft))||Number(logsMarginDraft)<0||Number(logsMarginDraft)>500} onClick={async()=>{setPriceBusy(true);try{await api.post('/api/admin/price-controls',{scope:'logs_margin',marginPercent:Number(logsMarginDraft)});setMessage('Social Logs profit markup saved.');await loadPriceControls();}catch(e){setMessage(e instanceof Error?e.message:'Markup could not be saved.');}finally{setPriceBusy(false);}}}>Save markup</button></div></div>
        <div style={{padding:16,border:'1px solid #e5eaf0',borderRadius:12,margin:'14px 0',background:'#f8fafc'}}><h3 style={{margin:'0 0 6px'}}>Rentals profit margin</h3><p style={{margin:'0 0 10px',color:'#64748b',fontSize:13}}>Set the margin to apply to verified rental supplier costs once a rental provider and fulfilment workflow are connected. Saving this setting does not enable customer rentals.</p><div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}><label htmlFor="rentals-margin">Profit margin (%)</label><input id="rentals-margin" type="number" min="0" max="99.99" step="0.01" value={rentalsMarginDraft} onChange={e=>setRentalsMarginDraft(e.target.value)} placeholder="Enter margin" style={{...styles.input,width:150,margin:0}}/><button type="button" style={{...styles.button,background:'#b58d47',color:'#102746'}} disabled={priceBusy||rentalsMarginDraft.trim()===''||!Number.isFinite(Number(rentalsMarginDraft))||Number(rentalsMarginDraft)<0||Number(rentalsMarginDraft)>99.99} onClick={async()=>{setPriceBusy(true);try{await api.post('/api/admin/price-controls',{scope:'rentals_margin',marginPercent:Number(rentalsMarginDraft)});setMessage('Rentals profit margin saved. Customer rentals remain disabled until fulfilment is verified.');await loadPriceControls();}catch(e){setMessage(e instanceof Error?e.message:'Margin could not be saved.');}finally{setPriceBusy(false);}}}>Save margin</button></div>{rentalsMarginDraft===''&&<small style={{display:'block',marginTop:8,color:'#a33'}}>No default margin is assumed. Configure this before rental pricing is enabled.</small>}</div>
        <div style={{display:'flex',gap:10,flexWrap:'wrap',margin:'16px 0'}}><button type="button" style={styles.button} disabled={priceBusy} onClick={()=>void loadPriceControls()}><RefreshCw size={15}/> Refresh products</button><button type="button" style={{...styles.button,background:'#b58d47',color:'#102746'}} onClick={()=>{const productName=window.prompt('Product name (eligible digital service only)');if(!productName)return;const supplierName=window.prompt('Supplier name');if(!supplierName)return;const supplierCost=Number(window.prompt('Supplier cost in Naira','0'));if(!Number.isSafeInteger(supplierCost)||supplierCost<0){setMessage('Enter a valid supplier cost.');return;}void api.post('/api/admin/price-controls',{productName,supplierName,supplierCost,sellingPrice:0}).then(()=>loadPriceControls()).catch(e=>setMessage(e instanceof Error?e.message:'Product could not be added.'));}}>+ Add supplier product</button></div>
        <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',minWidth:900,fontSize:13}}><thead><tr>{['Product Name','Supplier','Supplier Cost (Admin Only)','LogifyX Selling Price','Profit','Status','Availability','Action'].map(h=><th key={h} align="left" style={{padding:10,borderBottom:'1px solid #e5eaf0'}}>{h}</th>)}</tr></thead><tbody>
        {priceControls.map((p:any)=>{const draft=Number(priceDrafts[p.id]??p.sellingPrice??0);const invalid=draft<Number(p.supplierCost);return <tr key={p.id}><td style={{padding:10,borderBottom:'1px solid #edf0f4'}}>{p.productName}</td><td>{p.supplierName}</td><td>{naira(Number(p.supplierCost)*100)}</td><td><input aria-label={'Selling price for '+p.productName} type="number" min="0" value={priceDrafts[p.id]??p.sellingPrice??0} onChange={e=>setPriceDrafts(v=>({...v,[p.id]:e.target.value}))} style={{...styles.input,width:130,margin:0}}/>{invalid&&<small style={{display:'block',color:'#b42318',maxWidth:180}}>Selling price cannot be less than supplier cost</small>}</td><td style={{color:invalid?'#b42318':'#16804a',fontWeight:800}}>{naira(Math.max(0,draft-Number(p.supplierCost))*100)}</td><td>{String(p.status).toUpperCase()}{p.hidden?' · HIDDEN':''}</td><td><select value={p.availability} onChange={e=>void savePriceControl(p.id,{availability:e.target.value})}><option value="in_stock">In Stock</option><option value="out_of_stock">Out of Stock</option></select></td><td><div style={{display:'flex',gap:5,flexWrap:'wrap'}}><button type="button" disabled={priceBusy||invalid||draft<=0} style={{...styles.button,padding:'7px 9px',fontSize:11}} onClick={()=>void savePriceControl(p.id,{sellingPrice:draft,status:'approved',hidden:false})}>{p.status==='approved'?'Save & Approve':'Approve'}</button><button type="button" disabled={priceBusy} style={{...styles.button,padding:'7px 9px',fontSize:11,background:'#fff',color:'#a33',border:'1px solid #e3caca'}} onClick={()=>void savePriceControl(p.id,{status:'rejected',hidden:true})}>Reject</button><button type="button" disabled={priceBusy} style={{...styles.button,padding:'7px 9px',fontSize:11,background:'#64748b'}} onClick={()=>void savePriceControl(p.id,{hidden:!p.hidden})}>{p.hidden?'Show':'Hide'}</button></div></td></tr>})}
        </tbody></table></div>{!priceControls.length&&<div className="lx-admin-empty">{priceBusy?'Loading price controls…':priceError?'Price controls are unavailable. Use Refresh products to try again.':'No products found'}</div>}
      </section>}
      {admin && tab === 'finance' && <section className="lx-admin-panel">
        <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><div><h2>Finance &amp; Treasury</h2><p>Read-only financial position from recorded LogifyX records. This does not represent your OPay bank balance.</p></div><button type="button" style={styles.button} disabled={financeBusy} onClick={()=>void loadFinance()}><RefreshCw size={15}/> Refresh</button></div>
        {financeBusy && <p>Loading verified finance records…</p>}
        {financeData && <>
          <div className="lx-admin-metric-grid">
            <article><small>Recorded Treasury Cash</small><strong>{financeData.treasuryReconciled ? naira(Number(financeData.treasuryCashKobo||0)) : 'Not reconciled'}</strong><em>{financeData.treasuryEntryCount||0} posted treasury entries</em></article>
            <article><small>Customer Wallet Liabilities</small><strong>{naira(Number(financeData.customerLiabilitiesKobo||0))}</strong><em>{financeData.customerWalletCount||0} wallet records</em></article>
            <article><small>Lifetime Customer Deposits</small><strong>{naira(Number(financeData.walletDepositsKobo||0))}</strong><em>Verified funding credits recorded in wallet ledgers</em></article>
            <article><small>Completed Wallet Spending</small><strong>{naira(Number(financeData.walletSpentKobo||0))}</strong><em>Captured purchases, not pending reservations</em></article>
            <article><small>Wallet Funds Reserved</small><strong>{naira(Number(financeData.walletReservedKobo||0))}</strong><em>Currently unresolved provider orders</em></article>
            <article><small>Pending Wallet Deposits</small><strong>{naira(Number(financeData.pendingTopupsKobo||0))}</strong><em>{financeData.pendingTopupCount||0} awaiting verification</em></article>
            <article><small>Supplier Costs</small><strong>See Revenue</strong><em>Only verified cost snapshots are counted</em></article>
          </div>
          {!financeData.treasuryReconciled && <div className="lx-admin-notice" role="status">No posted treasury entries were found. Treasury cash is therefore not yet established; no opening balance has been assumed. Record and reconcile actual deposits and movements before treating this as available cash.</div>}
          <div className="lx-admin-notice" style={{marginTop:14}}>Customer wallet balances are liabilities owed to customers, not LogifyX profit. Pending deposits are not included in treasury cash or customer wallet balances.</div>
          <div className="lx-admin-notice" style={{marginTop:14}}>{Number(financeData.walletReconciliationIssues||0)===0?'All customer wallet records currently reconcile against their recorded deposits, adjustments, spending, refunds and active reservations.':`${financeData.walletReconciliationIssues} customer wallet record(s) need reconciliation review. Do not manually change balances to clear a difference.`}</div>
          <h3 style={{marginTop:22}}>Customer wallet statements</h3>
          <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',minWidth:950,fontSize:13}}><thead><tr>{['Customer ID','Available','Deposited','Completed spent','Reserved','Refunded','Difference / status'].map(h=><th key={h} align="left" style={{padding:10,borderBottom:'1px solid #e5eaf0'}}>{h}</th>)}</tr></thead><tbody>{(financeData.walletAccounts||[]).map((row:any)=><tr key={row.userId}><td>{row.userId}</td><td>{naira(Number(row.balanceKobo||0))}</td><td>{naira(Number(row.depositsKobo||0))}</td><td>{naira(Number(row.spentKobo||0))}</td><td>{naira(Number(row.reservedKobo||0))}</td><td>{naira(Number(row.refundsKobo||0))}</td><td style={{color:row.reconciliationStatus==='reconciled'?'#16804a':'#b42318',fontWeight:700}}>{row.reconciliationStatus==='reconciled'?'RECONCILED':naira(Number(row.reconciliationDeltaKobo||0))+' · REVIEW'}</td></tr>)}</tbody></table></div>
          <h3 style={{marginTop:22}}>Finance ledger</h3>
          <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',minWidth:850,fontSize:13}}><thead><tr>{['Date','Account','Entry','Direction','Amount','Reference','Status','Reason'].map(h=><th key={h} align="left" style={{padding:10,borderBottom:'1px solid #e5eaf0'}}>{h}</th>)}</tr></thead><tbody>{(financeData.entries||[]).map((row:any)=><tr key={row.id}><td>{row.createdAt?new Date(row.createdAt).toLocaleString('en-NG'):'—'}</td><td>{row.accountType}</td><td>{row.entryType}</td><td>{row.direction}</td><td>{naira(Number(row.amountKobo||0))}</td><td>{row.reference}</td><td>{row.status}</td><td>{row.reason||'—'}</td></tr>)}</tbody></table></div>
          {!(financeData.entries||[]).length && <div className="lx-admin-empty">No finance-ledger entries have been recorded yet.</div>}
        </>}
      </section>}
      {admin && tab === 'revenue' && <section className="lx-admin-panel">
        <h2>Revenue</h2><p>Revenue is customer money received. Profit is revenue less recorded supplier cost.</p>
        <div style={{display:'flex',gap:10,flexWrap:'wrap',margin:'14px 0'}}><label>Date <select value={revenueDate} onChange={e=>setRevenueDate(e.target.value)}><option value="today">Today</option><option value="week">This Week</option><option value="month">This Month</option><option value="all">All Time</option></select></label><label>Product Type <select value={revenueType} onChange={e=>setRevenueType(e.target.value)}><option value="all">All</option>{['SMM','SMS','Social Logs','Storefront'].map(x=><option key={x} value={x}>{x}</option>)}</select></label><label>Status <select value={revenueStatus} onChange={e=>setRevenueStatus(e.target.value)}><option value="all">All</option>{['Completed','Refunded','Pending'].map(x=><option key={x}>{x}</option>)}</select></label><button style={styles.button} disabled={priceBusy} onClick={()=>void loadRevenue()}><RefreshCw size={15}/> Refresh</button></div>
        {(()=>{const now=new Date();const rows=revenueOrders.filter(o=>{const d=new Date(o.createdAt);const dateOk=revenueDate==='all'||(revenueDate==='today'?d.toDateString()===now.toDateString():revenueDate==='week'?now.getTime()-d.getTime()<=7*86400000&&d<=now: d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth());return dateOk&&(revenueType==='all'||o.productType===revenueType)&&(revenueStatus==='all'||o.status===revenueStatus);});const counted=rows.filter(o=>o.countsInRevenue);const revenue=counted.reduce((n,o)=>n+Number(o.sellingPriceKobo||0),0);const cost=counted.reduce((n,o)=>n+Number(o.supplierCostKobo||0),0);const missing=counted.some(o=>!o.costComplete);const profit=counted.reduce((n,o)=>n+(o.profitKobo===null?0:Number(o.profitKobo||0)),0);return <><div className="lx-admin-metric-grid"><article><small>Total Revenue</small><strong>{naira(revenue)}</strong></article><article><small>Supplier Cost</small><strong>{naira(cost)}</strong></article><article><small>LogifyX Profit</small><strong style={{color:'#16804a'}}>{missing?'Partial · ':''}{naira(profit)}</strong></article><article><small>Total Orders</small><strong>{counted.length}</strong></article></div>{missing&&<div className="lx-admin-notice" role="status">Some paid orders do not contain a saved supplier-cost snapshot. Their cost and profit are excluded from the calculated profit until the underlying order records are reconciled; revenue remains counted.</div>}<div style={{overflowX:'auto',marginTop:16}}><table style={{width:'100%',borderCollapse:'collapse',minWidth:900,fontSize:13}}><thead><tr>{['Order ID','Product','Customer','Selling Price','Supplier Cost','LogifyX Profit','Status','Date'].map(h=><th key={h} align="left" style={{padding:10,borderBottom:'1px solid #e5eaf0'}}>{h}</th>)}</tr></thead><tbody>{rows.map(o=><tr key={o.id}><td>{o.id}</td><td>{o.product}</td><td>{o.customer}</td><td>{naira(o.sellingPriceKobo)}</td><td>{naira(o.supplierCostKobo)}</td><td style={{color:o.profitKobo===null?'#b7791f':o.profitKobo>=0?'#16804a':'#b42318',fontWeight:700}}>{o.profitKobo===null?'Cost missing':naira(o.profitKobo)}</td><td>{o.status}</td><td>{o.createdAt?new Date(o.createdAt).toLocaleDateString('en-NG'):'—'}</td></tr>)}</tbody></table></div>{!rows.length&&<div className="lx-admin-empty">No orders match these filters.</div>}</>})()}
      </section>}
      {admin && tab === 'logs' && <section className="lx-admin-panel">
        <h2>Social Logs reconciliation</h2>
        <p>Review customer-funded supplier orders that need a confirmed outcome. This queue does not expose delivery credentials or allow automatic refunds.</p>
        <div className="lx-admin-notice">Do not release a reservation until the supplier confirms that no purchase or charge occurred. Never retry an order with an uncertain supplier outcome.</div>
        <button type="button" style={styles.button} disabled={logsReconciliationBusy} onClick={() => { setLogsReconciliationBusy(true); void api.get('/api/admin/xclusiveplugs/logs-reconciliation').then(result => { setLogsReconciliation(Array.isArray(result.data?.orders) ? result.data.orders : []); setLogsSupplierHistory(Array.isArray(result.data?.supplierOrders) ? result.data.supplierOrders : []); setLogsReconciliationError(''); }).catch(() => setLogsReconciliationError('The reconciliation queue could not be loaded.')).finally(() => setLogsReconciliationBusy(false)); }}><RefreshCw size={15}/> Refresh queue</button>
        {logsReconciliationError && <p role="alert" style={{ color: '#a33' }}>{logsReconciliationError}</p>}
        <div className="lx-admin-notice" style={{marginTop:12}}>Supplier history is account-wide and does not identify LogifyX customers or include delivered account details. Where a supplier order reference was saved, the dashboard highlights an exact reference match and shows whether quantity and amount agree. All outcomes still require manual review; no automatic capture, release, refund or retry is performed.</div>
        <h3 style={{marginTop:20}}>Supplier order history</h3>
        {logsSupplierHistory.length ? <div style={{display:'grid',gap:10,marginBottom:18}}>{logsSupplierHistory.map((order:any,index:number)=><article key={String(order.orderId??index)} className="lx-credential"><b>{order.productName || ('Supplier product '+(order.productId??''))}</b><small>Supplier order: {order.orderId ?? '—'} · {String(order.status??'unknown').toUpperCase()}</small><small>Product ID {order.productId??'—'} · Qty {order.quantity??'—'}</small><strong>{order.currency??'NGN'} {order.total??'—'}</strong><small>Unit price: {order.unitPrice??'—'} · {order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Date unavailable'}</small></article>)}</div> : <div className="lx-admin-empty">No supplier Logs orders were returned.</div>}
        <h3>Customer reservations needing review</h3>
        {logsReconciliationBusy ? <div className="lx-admin-empty">Loading pending orders…</div> : logsReconciliation.length ? <div style={{ display:'grid',gap:12,marginTop:16 }}>
          {logsReconciliation.map((order:any) => {
            const supplierMatch = order.providerOrderId ? logsSupplierHistory.find((item:any) => String(item.orderId) === String(order.providerOrderId)) : null;
            const supplierCurrencyMatches = supplierMatch && String(supplierMatch.currency ?? '').toUpperCase() === 'NGN';
            const supplierTotalValue = supplierMatch ? Number(supplierMatch.total) : NaN;
            const supplierTotalKobo = Number.isFinite(supplierTotalValue) ? Math.round(supplierTotalValue * 100) : null;
            const amountMatches = supplierCurrencyMatches && Number.isSafeInteger(supplierTotalKobo) && Number.isSafeInteger(Number(order.supplierExpectedTotalKobo)) && supplierTotalKobo === Number(order.supplierExpectedTotalKobo);
            const quantityMatches = supplierMatch && Number(supplierMatch.quantity) === Number(order.quantity);
            return <article key={order.id} className="lx-credential">
              <b>{order.productName}</b><strong style={{ color:'#a77b32',fontSize:18 }}>{naira(order.amountKobo)}</strong>
              <small>Customer reference: {order.id}</small><small>Customer ID: {order.userId}</small>
              <small>Category {order.categoryId ?? '—'} · Quantity {order.quantity}</small>
              <small>Status: {String(order.status).replaceAll('_',' ').toUpperCase()}</small>
              <small>Supplier order: {order.providerOrderId || 'Not confirmed'}</small>
              {supplierMatch ? <div className="lx-admin-notice" style={{marginTop:8}}>
                <b>Exact supplier reference match found</b>
                <small style={{display:'block'}}>Supplier status: {String(supplierMatch.status ?? 'unknown').toUpperCase()}</small>
                <small style={{display:'block'}}>Quantity: {quantityMatches ? 'MATCH' : 'MISMATCH'} · Currency: {supplierCurrencyMatches ? 'NGN' : 'NOT NGN / UNKNOWN'} · Amount: {amountMatches ? 'MATCH' : 'MISMATCH'}</small>
                <small style={{display:'block'}}>Supplier total: {supplierMatch.currency ?? 'NGN'} {supplierMatch.total ?? '—'} · Supplier quantity: {supplierMatch.quantity ?? '—'}</small>
              </div> : <small>No exact supplier order reference match is currently available.</small>}
              <small>Encrypted delivery saved: {order.hasEncryptedDelivery ? 'Yes' : 'No'}</small>
              {order.failureReason && <small>Supplier response: {order.failureReason}</small>}
              <small>Last update: {order.updatedAt ? new Date(order.updatedAt).toLocaleString() : '—'}</small>
            </article>;
          })}
        </div> : <div className="lx-admin-empty">No Social Logs orders currently require reconciliation.</div>}
      </section>}
      {tab === 'logs' && admin && <section style={styles.card}>
        <h2 style={{marginTop:0}}>Boost Socials reconciliation</h2>
        <p>Review customer wallet reservations against the supplier's Boost order history. This is a read-only review: no automatic capture, release, refund or retry is performed.</p>
        <div className="lx-admin-notice">Only an exact supplier order ID is treated as a match. Check the supplier status, quantity, currency and amount before taking any manual action. Uncertain outcomes must not be retried.</div>
        <button type="button" style={{...styles.button,marginTop:12}} disabled={boostReconciliationBusy} onClick={()=>{setBoostReconciliationBusy(true);void api.get('/api/admin/xclusiveplugs/boost-reconciliation').then(result=>{setBoostReconciliation(Array.isArray(result.data?.orders)?result.data.orders:[]);setBoostSupplierHistory(Array.isArray(result.data?.supplierOrders)?result.data.supplierOrders:[]);setBoostReconciliationError('');}).catch(()=>setBoostReconciliationError('Boost reconciliation queue could not be loaded.')).finally(()=>setBoostReconciliationBusy(false));}}><RefreshCw size={15}/> Refresh Boost queue</button>
        {boostReconciliationError && <p role="alert" style={{color:'#a33'}}>{boostReconciliationError}</p>}
        <h3 style={{marginTop:20}}>Supplier Boost order history</h3>
        {boostSupplierHistory.length ? <div style={{display:'grid',gap:10}}>{boostSupplierHistory.map((item:any,index:number)=><article key={String(item.orderId??index)} className="lx-credential"><b>{item.serviceName||'Boost service'}</b><small>Supplier order: {item.orderId??'—'} · {String(item.status??'unknown').toUpperCase()}</small><small>Quantity: {item.quantity??'—'} · {item.currency??'NGN'} {item.price??'—'}</small></article>)}</div> : <div className="lx-admin-empty">No supplier Boost orders returned.</div>}
        <h3 style={{marginTop:20}}>Customer reservations needing review</h3>
        {boostReconciliationBusy ? <div className="lx-admin-empty">Loading Boost reconciliation…</div> : boostReconciliation.length ? <div style={{display:'grid',gap:12}}>{boostReconciliation.map((order:any)=>{
          const match=order.providerOrderId?boostSupplierHistory.find((item:any)=>String(item.orderId)===String(order.providerOrderId)):null;
          const currencyOk=match&&String(match.currency??'').toUpperCase()==='NGN';
          const supplierAmount=match?Number(match.price):NaN;
          const amountOk=currencyOk&&Number.isFinite(supplierAmount)&&Math.round(supplierAmount*100)===Number(order.amountKobo);
          const quantityOk=match&&Number(match.quantity)===Number(order.quantity);
          return <article key={order.id} className="lx-credential">
            <b>{order.serviceName}</b><strong style={{color:'#a77b32',fontSize:18}}>{naira(order.amountKobo)}</strong>
            <small>Customer reference: {order.id} · Customer ID: {order.userId}</small>
            <small>Category: {order.category||'—'} · Service ID: {order.serviceId||'—'} · Quantity: {order.quantity}</small>
            <small>Status: {String(order.status).replaceAll('_',' ').toUpperCase()} · Supplier reference: {order.providerOrderId||'Not confirmed'}</small>
            <small>Target: {order.link}</small>
            {match?<div className="lx-admin-notice" style={{marginTop:8}}><b>Exact supplier order reference match</b><small style={{display:'block'}}>Supplier status: {String(match.status??'unknown').toUpperCase()}</small><small style={{display:'block'}}>Quantity: {quantityOk?'MATCH':'MISMATCH'} · Currency: {currencyOk?'NGN':'MISMATCH / UNKNOWN'} · Amount: {amountOk?'MATCH':'MISMATCH'}</small></div>:<small>No exact supplier order reference match is currently available.</small>}
            {order.failureReason&&<small>Recorded supplier response: {order.failureReason}</small>}
            <small>Last updated: {order.updatedAt?new Date(order.updatedAt).toLocaleString():'—'}</small>
          </article>;
        })}</div>:<div className="lx-admin-empty">No Boost Socials reservations currently require reconciliation.</div>}
      </section>}
      {tab === 'payments' && admin && <section style={styles.card}>
        <h2 style={{ marginTop: 0 }}>OPay transfer verification</h2>
        <p style={{ color: '#778397' }}>Check your OPay account transaction history first. A customer's transfer reference alone is not proof of payment. Approve only when the exact amount has arrived.</p>
        <button style={{ ...styles.button, marginBottom: 16 }} onClick={() => void load()}><RefreshCw size={15} /> Refresh orders</button>
        {adminOrders.filter(order => order.paymentMethod === 'opay_manual_transfer').length ? adminOrders.filter(order => order.paymentMethod === 'opay_manual_transfer').map(order => <div key={order.id} className="lx-credential" style={{ marginBottom: 14 }}>
          <b>{order.items.map(item => item.name + ' × ' + item.quantity).join(', ')}</b>
          <small>Order: {order.id}</small>
          <small>Customer: {order.email}</small>
          <strong style={{ color: '#a77b32', fontSize: 20 }}>{naira(order.amount)}</strong>
          <small>Status: {order.status.toUpperCase()} · {String(order.paymentStatus || 'awaiting_customer_transfer').replaceAll('_', ' ').toUpperCase()}</small>
          <small>Transfer reference: {order.transferReference || 'Not submitted yet'}</small>
          {order.paymentStatus === 'awaiting_verification' && order.status !== 'paid' && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <button disabled={busy} style={styles.button} onClick={() => void reviewOrder(order.id, 'approve')}>Confirm funds & approve</button>
            <button disabled={busy} style={{ ...styles.button, background: '#fff', color: '#a33', border: '1px solid #e3caca' }} onClick={() => void reviewOrder(order.id, 'reject')}>Reject</button>
          </div>}
          {order.status === 'paid' && <><small style={{ color: '#16804a', fontWeight: 700 }}>APPROVED · {order.fulfillmentStatus.replaceAll('_', ' ').toUpperCase()}</small>{order.fulfillmentStatus === 'awaiting_stock' && <button disabled={busy} style={{...styles.button,marginTop:10}} onClick={() => void reviewOrder(order.id,'approve')}>Retry fulfilment with available stock</button>}</>}
        </div>) : <p style={{ color: '#778397' }}>No OPay orders have been created yet.</p>}
      </section>}
      {tab === 'esimPayments' && admin && <section style={styles.card}>
        <h2 style={{marginTop:0}}>eSIM OPay payment verification</h2>
        <p style={{color:'#778397'}}>Verify each transfer directly in your OPay transaction history. Submitting a transfer reference does not confirm payment. Confirming payment here does not place a supplier order.</p>
        <button style={{...styles.button,marginBottom:16}} onClick={()=>void load()}><RefreshCw size={15}/> Refresh eSIM payments</button>
        {adminEsimPayments.length ? adminEsimPayments.map(order=><div key={order.reference} className='lx-credential' style={{marginBottom:14}}>
          <b>{order.details?.planName || 'eSIM package'} · {order.details?.destination || 'Destination unavailable'}</b>
          <small>Payment: {order.reference}</small><small>Customer ID: {order.userId}</small>
          <strong style={{color:'#a77b32',fontSize:20}}>₦{(Number(order.amountKobo||0)/100).toLocaleString('en-NG')}</strong>
          <small>Status: {String(order.paymentStatus||order.status).replaceAll('_',' ').toUpperCase()}</small>
          <small>OPay transfer reference: {order.transferReference || 'Not submitted'}</small>
          {order.paymentStatus==='awaiting_verification' && <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:10}}>
            <button disabled={busy} style={styles.button} onClick={async()=>{if(!window.confirm('Have you independently confirmed this exact payment in OPay? This only marks payment confirmed; it does not order the eSIM.'))return;setBusy(true);try{await api.patch('/api/admin/esim-payments',{reference:order.reference,action:'confirm_payment'});setMessage('eSIM payment confirmed. Supplier order has not been placed.');await load();}catch(error){setMessage(error instanceof Error?error.message:'Could not confirm eSIM payment.');}finally{setBusy(false);}}}>Confirm payment</button>
            <button disabled={busy} style={{...styles.button,background:'#fff',color:'#a33',border:'1px solid #e3caca'}} onClick={async()=>{if(!window.confirm('Reject this eSIM payment submission?'))return;setBusy(true);try{await api.patch('/api/admin/esim-payments',{reference:order.reference,action:'reject_payment'});setMessage('eSIM payment submission rejected.');await load();}catch(error){setMessage(error instanceof Error?error.message:'Could not reject eSIM payment.');}finally{setBusy(false);}}}>Reject</button>
          </div>}
          {order.paymentStatus==='confirmed_manually'&&<div style={{display:'grid',gap:8,marginTop:10}}>
            <small style={{color:'#16804a',fontWeight:700}}>PAYMENT CONFIRMED · SUPPLIER STATUS: {String(order.supplierOrderStatus||'not_placed').replaceAll('_',' ').toUpperCase()}</small>
            {order.providerOrderId && order.supplierOrderStatus!=='delivered' && <button disabled={busy || esimSyncBusy===order.reference} style={{...styles.button,background:'#fff',color:'#0A1931',border:'1px solid #D4AF37',display:'inline-flex',alignItems:'center',gap:7}} onClick={async()=>{setEsimSyncBusy(order.reference);try{const result=await api.get('/api/esimtrade/order-status',{params:{reference:order.reference}});const data=result.data||{};setMessage(data.deliveryAvailable?'Supplier delivery retrieved securely. Refresh the customer order list to confirm the activation details are available.':('Supplier status checked: '+String(data.status||'processing')+'. Activation details have not been returned yet.'));await load();}catch(error){setMessage(error instanceof Error?error.message:'Could not retrieve supplier status. Please try again.');}finally{setEsimSyncBusy('');}}}><RefreshCw size={15}/>{esimSyncBusy===order.reference?'Checking supplier…':'Sync supplier status / retrieve delivery'}</button>}
            {!order.providerOrderId && ['ordered','unknown','submitting'].includes(String(order.supplierOrderStatus||'')) && <small style={{color:'#8a6a2c'}}>Supplier order number has not been returned yet. Refresh this payment later to check again.</small>}
            {!['ordered','delivered','submitting'].includes(String(order.supplierOrderStatus||'not_placed'))&&<button disabled={busy} style={styles.button} onClick={async()=>{if(!window.confirm('Payment was confirmed. Place this eSIM order with eSIMTrade now? This will spend supplier wallet funds.'))return;setBusy(true);try{const result=await api.patch('/api/admin/esim-payments',{reference:order.reference,action:'place_supplier_order'});setMessage(result.data?.supplierOrderCreated?'Supplier order submitted. Refresh to check delivery status.':'Supplier order status updated.');await load();}catch(error){setMessage(error instanceof Error?error.message:'Could not place the eSIM supplier order. Check the order status before retrying.');}finally{setBusy(false);}}}>Place eSIM supplier order</button>}
          </div>}
        </div>) : <p style={{color:'#778397'}}>No eSIM payment requests have been created yet.</p>}
      </section>}
      {tab === 'walletReviews' && admin && <section style={styles.card}>
        <h2 style={{ marginTop: 0 }}>Wallet bank-transfer requests</h2>
        <p style={{ color: '#778397' }}>Check the incoming transaction in OPay yourself. A submitted reference is not proof of payment. Only approve after confirming the exact amount has arrived.</p>
        <button style={{ ...styles.button, marginBottom: 16 }} onClick={() => void load()}><RefreshCw size={15} /> Refresh requests</button>
        {bankTopups.length ? bankTopups.map(item => <div key={item.id} className="lx-credential" style={{ marginBottom: 14 }}>
          <b>Customer wallet funding</b><small>Request: {item.id}</small><small>Customer: {item.email || item.userId}</small>
          <strong style={{ color: '#a77b32', fontSize: 20 }}>{naira(item.amountKobo)}</strong>
          <small>Submitted: {new Date(item.createdAt).toLocaleString()}</small><small>Transfer reference: {item.transferReference || 'Not supplied'}</small>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <button disabled={busy} style={styles.button} onClick={() => void reviewWalletTopup(item.id, 'approve')}>Confirm funds & credit wallet</button>
            <button disabled={busy} style={{ ...styles.button, background: '#fff', color: '#a33', border: '1px solid #e3caca' }} onClick={() => void reviewWalletTopup(item.id, 'reject')}>Reject</button>
          </div>
        </div>) : <p style={{ color: '#778397' }}>No wallet bank-transfer requests are awaiting review.</p>}
      </section>}
      {admin && tab === 'emailCentre' && <section style={styles.card}>
        <h2 style={{marginTop:0}}>Email Centre</h2>
        <p style={{color:'#778397'}}>Choose an automated email template, select customers, review the message and confirm before sending. All messages are sent through the configured LogifyX Resend account.</p>
        <div style={{display:'flex',gap:8,flexWrap:'wrap',margin:'12px 0'}}>
          <button type="button" style={styles.button} disabled={resendBusy} onClick={()=>void checkResendStatus()}>{resendBusy?'Checking Resend…':'Check Resend configuration'}</button>
        </div>
        {resendStatus && <div role="status" style={{margin:'10px 0 16px',padding:12,borderRadius:10,background:resendStatus.configured&&resendStatus.senderDomainVerified?'#edf8f0':'#fff5ed',color:'#172940'}}>
          <strong>{resendStatus.error || (resendStatus.configured&&resendStatus.senderDomainVerified?'Resend configuration is ready':'Resend configuration needs attention')}</strong>
          <p style={{margin:'8px 0 0',fontSize:13}}>API key present: {resendStatus.apiKeyPresent?'Yes':'No'} · API key valid: {resendStatus.apiKeyValid===true?'Yes':resendStatus.apiKeyValid===false?'No':'Not checked'}</p>
          <p style={{margin:'4px 0 0',fontSize:13}}>Sender format valid: {resendStatus.senderFormatValid?'Yes':'No'} · Sender domain: {resendStatus.senderDomain||'Not configured'} · Domain verified: {resendStatus.senderDomainVerified?'Yes':'No'}</p>
          {resendStatus.message && <p style={{margin:'6px 0 0',fontSize:13}}>{resendStatus.message}</p>}
        </div>}
        <div style={{margin:'14px 0',padding:14,border:'1px solid #e5eaf0',borderRadius:12}}>
          <h3 style={{margin:'0 0 6px'}}>Send test email</h3>
          <p style={{color:'#778397',margin:'0 0 10px'}}>Send a test message to deprinxc27@gmail.com. This does not create an order, issue a refund, or change any wallet balance.</p>
          <button type="button" style={styles.button} disabled={resendBusy} onClick={()=>void sendResendTest()}>{resendBusy?'Sending test email…':'Send test email'}</button>
          {resendTestStatus && <div role="status" style={{marginTop:12,padding:12,borderRadius:10,background:resendTestStatus.sent?'#edf8f0':'#fff5ed',color:'#172940'}}>
            <strong>{resendTestStatus.sent?'Resend accepted the test email':resendTestStatus.error||'Test result'}</strong>
            {resendTestStatus.message && <p>{resendTestStatus.message}</p>}
            {resendTestStatus.providerStatus && <small>Provider HTTP status: {resendTestStatus.providerStatus}</small>}
            {resendTestStatus.providerMessageId && <p><small>Message reference: {resendTestStatus.providerMessageId}</small></p>}
            {resendTestStatus.status && <small>HTTP status: {resendTestStatus.status}</small>}
            {resendTestStatus.path && <small> · Endpoint: {resendTestStatus.path}</small>}
          </div>}
          <small style={{display:'block',marginTop:8,color:'#778397'}}>“Accepted” means Resend accepted the message; it does not confirm inbox delivery.</small>
        </div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:14}}>
          <label>Message type<select style={styles.input} value={emailTemplate} onChange={e=>chooseEmailTemplate(e.target.value)}>{Object.entries(emailTemplates).map(([key,value])=><option key={key} value={key}>{value.label}</option>)}<option value="custom">Custom email</option></select></label>
          <label>Search customers<input style={styles.input} value={emailRecipientSearch} onChange={e=>setEmailRecipientSearch(e.target.value)} placeholder="Search name or email"/></label>
        </div>
        {orderTemplateKeys.includes(emailTemplate) && <div style={{marginTop:12}}><label>Order number<select style={styles.input} value={emailOrderId} onChange={e=>setEmailOrderId(e.target.value)}><option value=''>Choose an order for the selected customer</option>{adminOrders.filter((order:any)=>emailSelectedRecipients.length===1 && order.email?.toLowerCase()===appwriteUsers.find((item:any)=>item.id===emailSelectedRecipients[0])?.email?.toLowerCase()).map((order:any)=><option key={order.id} value={order.id}>#{order.id} · {(order.items||[]).map((item:any)=>item.name).join(', ')||'Order'} · {naira(Number(order.amount||0))} · {order.status}</option>)}</select></label>{selectedEmailOrder&&<small style={{display:'block',marginTop:6,color:'#64748b'}}>Selected order: #{selectedEmailOrder.id} · {(selectedEmailOrder.items||[]).map((item:any)=>item.name).join(', ')} · {naira(Number(selectedEmailOrder.amount||0))}</small>}</div>}
        <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',margin:'12px 0'}}>
          <b>{emailSelectedRecipients.length} selected</b>
          <button type="button" style={{...styles.button,padding:'8px 12px'}} onClick={()=>setEmailSelectedRecipients(appwriteUsers.filter(item=>item.email&&item.status&&(item.email+' '+item.name).toLowerCase().includes(emailRecipientSearch.trim().toLowerCase())).map(item=>item.id))}>Select filtered active customers</button>
          <button type="button" style={{...styles.button,padding:'8px 12px',background:'#fff',color:'#0A1931',border:'1px solid #d9e0e8'}} onClick={()=>setEmailSelectedRecipients([])}>Clear selection</button>
          <button type="button" style={{...styles.button,padding:'8px 12px'}} onClick={()=>void load()} disabled={busy}>Refresh customer list</button>
        </div>
        <div style={{maxHeight:260,overflowY:'auto',border:'1px solid #e5eaf0',borderRadius:12,padding:10,display:'grid',gap:7}}>
          {appwriteUsers.filter(item=>item.email&&(item.email+' '+item.name+' '+item.id).toLowerCase().includes(emailRecipientSearch.trim().toLowerCase())).map(customer=><label key={customer.id} style={{display:'flex',gap:10,alignItems:'center',padding:8,borderBottom:'1px solid #f0f2f5'}}>
            <input type="checkbox" checked={emailSelectedRecipients.includes(customer.id)} onChange={()=>toggleEmailRecipient(customer.id)}/>
            <span><b>{customer.name||'Customer'}</b><small style={{display:'block',color:'#64748b'}}>{customer.email}</small></span>
          </label>)}
          {!appwriteUsers.some(item=>item.email&&(item.email+' '+item.name+' '+item.id).toLowerCase().includes(emailRecipientSearch.trim().toLowerCase()))&&<p style={{color:'#778397'}}>No customers with an email address match this search.</p>}
        </div>
        <label style={{display:'block',marginTop:16}}>Email subject<input style={styles.input} maxLength={160} value={emailSubject} onChange={e=>{setEmailTemplate('custom');setEmailSubject(e.target.value)}}/></label>
        <label style={{display:'block',marginTop:12}}>Email message<textarea style={{...styles.input,minHeight:190,lineHeight:1.6}} maxLength={12000} value={emailBody} onChange={e=>{setEmailTemplate('custom');setEmailBody(e.target.value)}}/></label>
        <p style={{color:'#778397',fontSize:12}}>Personalisation tokens: <code>{'{{name}}'}</code>, <code>{'{{email}}'}</code>, <code>{'{{orderId}}'}</code>, <code>{'{{productName}}'}</code>, <code>{'{{orderAmount}}'}</code>, <code>{'{{orderStatus}}'}</code> and <code>{'{{orderDate}}'}</code>. Order tokens are populated from the selected order. Template drafts can be edited before sending. Sending is limited to 50 recipients per request.</p>
        <button type="button" style={{...styles.button,marginTop:8}} disabled={emailSendBusy||!emailSelectedRecipients.length} onClick={()=>void sendCustomerEmails()}>{emailSendBusy?'Sending emails…':`Review and send to ${emailSelectedRecipients.length} customer(s)`}</button>
        {emailSendResult&&<div role="status" style={{marginTop:14,padding:14,borderRadius:10,background:emailSendResult.error?'#fff5ed':'#edf8f0',color:'#172940'}}>
          <b>{emailSendResult.error||'Email send completed'}</b>
          {emailSendResult.sent!==undefined&&<p>Accepted: {emailSendResult.sent} · Failed: {emailSendResult.failed||0}</p>}
          {Array.isArray(emailSendResult.results)&&emailSendResult.results.map((item:any)=><div key={item.email} style={{fontSize:13,marginTop:5}}>{item.email} — {item.sent?'Accepted by Resend':item.error||'Failed'}</div>)}
          <small>“Accepted” means Resend accepted the message; it is not proof that it reached the inbox.</small>
        </div>}
      </section>}
      {tab === 'admin' && admin && <section style={styles.card}><h2 style={{ marginTop: 0 }}>Digital inventory & stock</h2><p style={{ color: '#778397' }}>Each credential line is one stock unit. Only the app owner can access this section. Customer-facing product APIs never expose inventory credentials.</p>
        <div className="lx-admin-grid"><label>Product<select style={styles.input} value={productId} onChange={e => setProductId(e.target.value)}>{inventoryCatalog.map(p => <option key={p.id} value={p.id}>{p.id} — {p.name}</option>)}</select></label><label>Account / credential<input style={styles.input} value={account} onChange={e => setAccount(e.target.value)} placeholder="Login, key or credential" /></label><label>Password (optional)<input style={styles.input} value={password} onChange={e => setPassword(e.target.value)} placeholder="Separate password if applicable" /></label><label>Notes / instructions<input style={styles.input} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional details" /></label></div>
        <button style={{ ...styles.button, marginTop: 14 }} disabled={busy} onClick={() => void saveManual()}><Plus size={15} /> Add account manually</button>
        <hr style={{ border: 0, borderTop: '1px solid #e4e9ef', margin: '24px 0' }} />
        <h3>Upload Stock / Files — multiple files</h3><p style={{color:'#778397',fontSize:13}}>Select multiple PDF, ZIP, EPUB, DOCX, XLSX, PPTX, JPG, PNG or WEBP files. Each file is stored privately and counts as one stock unit (max 10 MB each).</p><input ref={stockFilesRef} type="file" multiple accept=".pdf,.zip,.epub,.docx,.xlsx,.pptx,.jpg,.jpeg,.png,.webp" onChange={e=>void uploadStockFiles(e.target.files)}/><button style={{...styles.button,marginTop:10}} disabled={busy} onClick={()=>stockFilesRef.current?.click()}><Upload size={15}/> Select and upload multiple files</button>
        <h3 style={{marginTop:22}}>Bulk upload credentials (.txt)</h3><p style={{ color: '#778397', fontSize: 13 }}>Choose a .txt file or paste credentials below. Every non-empty line becomes one unit for the selected product. Maximum 100 per upload. Duplicate entries are skipped and reported.</p>
        <input type="file" accept=".txt,text/plain" onChange={async e => { const file=e.target.files?.[0]; if(file) setStockLines(await file.text()); e.currentTarget.value=''; }} />
        <textarea style={{ ...styles.input, minHeight: 120, fontFamily: 'monospace' }} value={stockLines} onChange={e => setStockLines(e.target.value)} placeholder={'credential-or-key-1\ncredential-or-key-2\ncredential-or-key-3'} />
        <button style={{ ...styles.button, marginTop: 10 }} disabled={busy} onClick={() => void importStockLines()}><Upload size={15} /> Upload text stock</button>
        <h3 style={{marginTop:22}}>Bulk CSV upload</h3><p style={{ color: '#778397', fontSize: 13 }}>Format: productId,account,password,notes — one item per row. Password may be blank for a single-line credential.</p>
        <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={e => void readFile(e.target.files?.[0])} />
        <textarea style={{ ...styles.input, minHeight: 100, fontFamily: 'monospace' }} value={csv} onChange={e => setCsv(e.target.value)} placeholder={'productId,account,password,notes\n14,user@example.com,Pass123,PIA VPN'} />
        <button style={{ ...styles.button, marginTop: 10 }} disabled={busy} onClick={() => void importCsv()}><Upload size={15} /> Import CSV stock</button>
        <h3 style={{ marginTop: 28 }}>Stock summary</h3>
        {inventoryCatalog.filter(p=>inventory.some(item=>item.productId===p.id)).map(p=>{const rows=inventory.filter(item=>item.productId===p.id);const sold=rows.filter(item=>['sold','assigned','delivered'].includes(String(item.status).toLowerCase())).length;const remaining=rows.filter(item=>item.status==='available').length;return <div key={p.id} style={{padding:12,marginBottom:10,border:'1px solid #e4e9ef',borderRadius:10}}><b>{p.name}</b><div style={{display:'flex',gap:16,flexWrap:'wrap',fontSize:13,marginTop:6}}><span>Total uploaded: {rows.length}</span><span>Sold: {sold}</span><span>Remaining: {remaining}</span></div></div>})}
        <h3 style={{ marginTop: 20 }}>Inventory items</h3><div className="lx-stock-list">{inventory.map(item => <div key={item.id}><span>{inventoryCatalog.find(p => p.id === item.productId)?.name ?? 'Product ' + item.productId}</span><small>{item.account}</small><b className={item.status === 'available' ? 'lx-available' : 'lx-assigned'}>{item.status}</b><small>Uploaded: {item.createdAt ? new Date(item.createdAt).toLocaleString() : '—'}</small>{item.orderId&&<small>Order: {item.orderId}</small>}{item.customerEmail&&<small>Customer: {item.customerEmail}</small>}<div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:8}}>{item.status === 'available' && <button type="button" disabled={busy} style={{...styles.button,padding:'6px 9px',fontSize:12}} onClick={()=>void updateInventoryStatus(item.id,'unavailable')}>Mark unavailable</button>}{item.status === 'unavailable' && <button type="button" disabled={busy} style={{...styles.button,padding:'6px 9px',fontSize:12}} onClick={()=>void updateInventoryStatus(item.id,'available')}>Mark available</button>}{['available','unavailable'].includes(item.status) && <button type="button" disabled={busy} style={{...styles.button,padding:'6px 9px',fontSize:12,background:'#fff',color:'#a33',border:'1px solid #e3caca'}} onClick={()=>void removeInventoryItem(item)}>Remove unused stock</button>}</div></div>)}</div>
      </section>}
      {!admin && <section className="lx-customer-care-dashboard">
        <div className="lx-care-copy"><small>Meet Our</small><h2>CUSTOMER CARE</h2><p>for Ads and Promotions • on This Site</p><div className="lx-care-actions">
          <button onClick={() => navigateToTab('support')}>🎧 Get Help</button>
          <button onClick={() => navigateToTab('assistant')}>📊 Learn About</button>
          <button onClick={() => { setSupportQuestion('I have a question about LogifyX services.'); navigateToTab('support'); }}>💬 Ask Questions</button>
        </div></div>
        <div className="lx-care-agent"><span>👨‍💼</span><b>Chat with Us →</b><button onClick={() => { setSupportDraft('Hello LogifyX team, I would like to chat with customer care.'); navigateToTab('support'); }}>Chat with Us</button></div>
      </section>}
      {message && <div className="lx-dash-message" role="status">{message}<button onClick={() => setMessage('')}>×</button></div>}
      {!admin && <button onClick={() => void load()} style={{ ...styles.button, background: '#fff', color: '#14243a', border: '1px solid #d8e0e9', display: 'inline-flex', gap: 8, alignItems: 'center' }}><RefreshCw size={15} /> Refresh dashboard</button>}
      {admin && <button type="button" onClick={openAdminSupportInbox} aria-label={unreadSupportCount ? `Open support inbox, ${unreadSupportCount} unread customer messages` : 'Open support inbox'} style={{ position: 'fixed', right: 22, bottom: 24, zIndex: 120, display: 'inline-flex', alignItems: 'center', gap: 10, minHeight: 54, padding: '0 18px', border: '1px solid #d4af37', borderRadius: 28, background: '#0A1931', color: '#fff', boxShadow: '0 10px 28px rgba(10,25,49,.28)', fontWeight: 800, cursor: 'pointer' }}>
        <span style={{ position: 'relative', display: 'inline-flex' }}><Inbox size={20}/><Bell size={12} style={{ position: 'absolute', right: -7, top: -6, color: '#ffc107', fill: unreadSupportCount ? '#ffc107' : 'none' }}/></span>
        <span>Inbox</span>
        {unreadSupportCount > 0 && <span aria-live="polite" style={{ minWidth: 22, height: 22, padding: '0 6px', display: 'inline-grid', placeItems: 'center', borderRadius: 12, background: '#ffc107', color: '#0A1931', fontSize: 12, fontWeight: 900 }}>{unreadSupportCount > 99 ? '99+' : unreadSupportCount}</span>}
      </button>}
      </div></main>
    </div>

  </div>;
}
