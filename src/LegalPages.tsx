import { useEffect } from 'react';
const policies = {
  "/terms": {
    "title": "Terms of Service",
    "intro": "Welcome to LogifyX. By creating an account, funding your wallet, or buying any product on LogifyX, you agree to these Terms.",
    "sections": [
      [
        "Eligibility",
        "You must be 18 years or older to use LogifyX. You are responsible for keeping your LogifyX login details safe. Any activity on your account is your responsibility."
      ],
      [
        "Our Products",
        "LogifyX sells digital products including social media accounts, eSIMs, virtual numbers, VPN and related digital services. Product availability, price and stock can change at any time without notice."
      ],
      [
        "Wallet and Payment",
        "All purchases are paid from your LogifyX wallet balance. Wallet funding is final once credited. Always confirm product name, type and price before buying. LogifyX is not responsible for purchases made in error after delivery details have been viewed."
      ],
      [
        "Delivery",
        "Digital products are delivered instantly to your dashboard after successful purchase, unless stated otherwise. It is your responsibility to save your delivery details immediately and change passwords where applicable."
      ],
      [
        "Account Use",
        "After successful login, how you use any account or product is entirely your responsibility. LogifyX does not guarantee that any third-party platform (Facebook, Instagram, X, TikTok, Telegram, WhatsApp or others) will not restrict, suspend or ban an account based on your activity, IP address, device or usage. Always follow the rules of the platform you are using."
      ],
      [
        "Replacement and Refund",
        "Replacement and refund are covered under our Refund Policy. Claims must be reported within 24 hours of purchase with valid proof. Fake claims will lead to suspension."
      ],
      [
        "Prohibited Activity",
        "You must not use LogifyX for fraud, chargeback abuse, fake refund claims, or to harm other users. LogifyX may suspend or permanently ban any account involved in fraud, and wallet balance may be forfeited."
      ],
      [
        "Limitation of Liability",
        "LogifyX provides products as described at the time of sale. We are not liable for losses caused by third-party platforms, network providers, your device, or your use of a product after delivery. Our maximum liability is limited to the amount you paid for the specific product in question."
      ],
      [
        "Changes to These Terms",
        "LogifyX may update these Terms at any time. Continued use of the website after changes means you accept the updated Terms."
      ],
      [
        "Contact",
        "For support, contact us on Live Chat or WhatsApp with your username and order ID."
      ]
    ],
    "ending": "By using LogifyX, you confirm that you have read, understood and agreed to these Terms of Service."
  },
  "/privacy": {
    "title": "Privacy Policy",
    "intro": "At LogifyX, we respect your privacy. This policy explains what information we collect and how we use it.",
    "sections": [
      [
        "Information We Collect",
        "When you register and use LogifyX, we may collect your username, email address, phone number, wallet funding records, order history, and support messages. We also collect basic technical information such as device type and IP address for security purposes."
      ],
      [
        "How We Use Your Information",
        "We use your information to create and manage your account, process wallet funding and orders, deliver digital products, provide customer support, prevent fraud, and improve our services."
      ],
      [
        "Payment Information",
        "Wallet payments are processed through our payment providers. LogifyX does not store your full bank card details on our servers."
      ],
      [
        "Sharing Your Information",
        "We do not sell your personal information to third parties. We may share limited information only with payment providers to process transactions, or where required by law."
      ],
      [
        "Cookies",
        "LogifyX may use cookies to keep you logged in, remember your preferences, and understand how visitors use the website. You can disable cookies in your browser, but some features may not work properly."
      ],
      [
        "Data Security",
        "We take reasonable steps to protect your account and personal information. You are also responsible for keeping your password safe and not sharing your login details with anyone. LogifyX will never ask for your password on WhatsApp or Live Chat."
      ],
      [
        "Your Rights",
        "You may contact support to request correction of your account information or deletion of your LogifyX account. Some records, such as order and payment history, may be retained for fraud prevention and legal purposes."
      ],
      [
        "Children",
        "LogifyX is for users 18 years and above. We do not knowingly collect information from anyone under 18."
      ],
      [
        "Changes to This Policy",
        "We may update this Privacy Policy at any time. Continued use of LogifyX after changes means you accept the updated policy."
      ],
      [
        "Contact",
        "For privacy questions, contact us on Live Chat or WhatsApp."
      ]
    ],
    "ending": "By using LogifyX, you agree to this Privacy Policy."
  },
  "/refund-policy": {
    "title": "Refund Policy",
    "intro": "At LogifyX, we want every customer to buy with confidence. Please read this policy carefully before purchasing.",
    "sections": [
      [
        "Replacement Guarantee",
        "If any account or product you buy is invalid, has wrong login details, or is dead on arrival, report to support within 24 hours of purchase with screenshot or screen recording as proof. We will replace it with the same type of product. If replacement is not available, we will refund the amount to your LogifyX wallet."
      ],
      [
        "Successful Login",
        "Once you successfully log in to an account and change the password/email, the sale is complete. LogifyX is not responsible for restrictions, bans, or loss of account caused by your activity, IP address, device, posting, or how you use the account after delivery."
      ],
      [
        "eSIM, Numbers and VPN",
        "No refund after an eSIM has been activated, a number has been used for verification, or VPN details have been delivered and confirmed working. If the product does not work at all and we cannot fix or replace it, we will refund to your LogifyX wallet."
      ],
      [
        "Wrong Purchase",
        "If you purchased the wrong product by mistake and have not viewed or used the delivery details, contact support within 1 hour for a wallet refund. Once delivery details have been viewed, no refund will be issued."
      ],
      [
        "Wallet Refunds",
        "All approved refunds are credited to your LogifyX wallet within 24 hours and can be used to buy any product on LogifyX. Refund to bank account is only available if LogifyX fails to deliver a product completely."
      ],
      [
        "Fraud",
        "Any attempt to claim refund with fake proof, or after successfully using a product, will lead to account suspension and loss of wallet balance."
      ]
    ],
    "ending": "Need help? Contact support on Live Chat or WhatsApp with your order ID."
  }
  ,
  "/about": {
    "title": "About LogifyX",
    "intro": "Welcome to LogifyX, your trusted digital marketplace for social media accounts, eSIMs, virtual numbers, VPN and other digital products. We built LogifyX to make buying digital products in Nigeria fast, safe and stress-free. No more waiting for manual delivery or fear of fake sellers. Fund your wallet, choose your product, and get instant delivery to your dashboard.",
    "sections": [
      ["What We Offer", "Social media accounts; eSIMs and virtual numbers; VPN and other digital services; instant delivery after successful payment; a wallet system for fast checkout; and replacement support for invalid products reported within 24 hours."],
      ["Why Customers Choose LogifyX", "We focus on verified products, clear prices, fast delivery and real support. If anything goes wrong with your order, our support team is available on Live Chat and WhatsApp to help you."],
      ["Our Promise", "Clear product descriptions, no hidden charges, and honest support. What you see is what you pay for, and what you buy is what we deliver."]
    ],
    "ending": "Need help or have a question before buying? Contact us on Live Chat or WhatsApp. We are here to help. LogifyX - Your Trusted Digital Marketplace."
  }
  ,
  "/help-centre": {
    "title": "Help Centre",
    "intro": "Need help? Find quick answers below or contact support on Live Chat / WhatsApp.",
    "sections": [
      ["How do I buy on LogifyX?", "Create an account, fund your wallet, choose a product, confirm the price and pay from your wallet. Delivery will show instantly in your dashboard/order history."],
      ["How do I fund my wallet?", "Go to Wallet > Fund Wallet, enter the amount and complete payment. Your balance will update after successful payment. If payment succeeds but your wallet is not credited after 10 minutes, contact support with payment proof."],
      ["How fast is delivery?", "Most products are delivered instantly after successful payment, unless the product description says otherwise."],
      ["Where do I see my purchased product?", "Go to Dashboard > Orders / My Purchases and open the order to view delivery details. Save your details immediately."],
      ["What if account login is wrong or dead?", "Do not keep trying many times. Take a screenshot or screen recording and report it to support within 24 hours with your order ID for replacement. See our Refund Policy."],
      ["Can I get a refund to my bank?", "Approved refunds go to your LogifyX wallet. A bank refund is only available if LogifyX completely fails to deliver."],
      ["I bought the wrong product. What do I do?", "Contact support within 1 hour if you have not viewed the delivery details. Once details are viewed, no refund."],
      ["How does eSIM / virtual number work?", "Follow the instructions in your order delivery. Make sure your phone supports eSIM before buying. No refund after activation/use."],
      ["I forgot my password", "Use Forgot Password on the login page. Never share your password with anyone. LogifyX will never ask for your password on WhatsApp or Live Chat."],
      ["How do I contact support?", "Use Live Chat on the website or WhatsApp support. Always send your username and order ID for faster help."]
    ],
    "ending": "Still need help? Contact support on Live Chat or WhatsApp."
  }
} as const;
export default function LegalPages() {
 const rawPath=typeof window!=='undefined'?window.location.pathname:'/terms';
 const path=rawPath.length>1?rawPath.replace(/\\/+$/, ''):rawPath;
 const isFaq=path==='/faqs';
 const policyPath=path==='/refund'?'/refund-policy':path;
 const policy=(isFaq ? policies['/help-centre'] : policies[policyPath as keyof typeof policies])||policies['/terms'];
 const isAbout=path==='/about';
 const isHelp=path==='/help-centre';
 const isContact=path==='/contact';
 useEffect(() => { if ((isHelp && window.location.hash === '#faqs') || isFaq) { const timer=window.setTimeout(() => document.getElementById('faqs')?.scrollIntoView({behavior:'smooth',block:'start'}), 80); return () => window.clearTimeout(timer); } }, [isHelp]);
 return <div className="lx-legal-page"><header className="lx-legal-header"><a href="/" aria-label="LogifyX home"><img src="/logifyx-official.png" alt="LogifyX"/></a><a href="/">Back to LogifyX</a></header><main className="lx-legal-card"><div className="lx-legal-kicker">{isAbout ? "LOGIFYX · ABOUT US" : isHelp || isFaq || isContact ? "LOGIFYX · CUSTOMER SUPPORT" : "LOGIFYX · POLICIES"}</div><h1>{isFaq ? 'FAQs' : isContact ? 'Contact LogifyX' : policy.title}</h1>{!isAbout && !isHelp && <p className="lx-legal-updated">Last updated: January 2027</p>}<p className="lx-legal-intro">{policy.intro}</p>{isContact && <section className="lx-help-landing"><p className="lx-help-eyebrow">CONTACT OUR TEAM</p><h2>We’re ready to help</h2><p className="lx-help-description">Reach LogifyX for order assistance, enquiries, or questions about our services.</p><div className="lx-help-grid"><a className="lx-help-tile" href="mailto:support@logifyx.xyz?subject=LogifyX%20Enquiry"><span className="lx-help-icon">01</span><strong>Email Support</strong><span>support@logifyx.xyz</span></a><a className="lx-help-tile" href="https://wa.me/2348109441124?text=Hello%20LogifyX%20Support%2C%20I%20would%20like%20to%20make%20an%20enquiry." target="_blank" rel="noopener noreferrer"><span className="lx-help-icon">02</span><strong>WhatsApp</strong><span>Chat with our care team</span></a><a className="lx-help-tile" href="/help-centre"><span className="lx-help-icon">03</span><strong>Help Centre</strong><span>Browse support options</span></a></div></section>}{isHelp && <section className="lx-help-landing" aria-labelledby="lx-help-title"><p className="lx-help-eyebrow">WE’RE HERE TO HELP</p><h2 id="lx-help-title">Customer Care – Ads and Promotions</h2><p className="lx-help-description">Need help with an ad, a promotion, or your order? Our team is here to make shopping, selling and support on LogifyX simple and stress-free.</p><div className="lx-help-grid"><a className="lx-help-tile" href="mailto:support@logifyx.xyz?subject=LogifyX%20Order%20Assistance"><span className="lx-help-icon">01</span><strong>Get Help</strong><span>Instant support and order assistance</span></a><a className="lx-help-tile" href="/about#what-we-offer"><span className="lx-help-icon">02</span><strong>Learn About</strong><span>Guides, ads and promotions</span></a><a className="lx-help-tile" href="#faqs"><span className="lx-help-icon">03</span><strong>Ask Questions</strong><span>FAQs and quick answers</span></a><a className="lx-help-tile" href="https://wa.me/2348109441124?text=Hello%20LogifyX%20Care%20Team%2C%20I%20need%20assistance." target="_blank" rel="noopener noreferrer"><span className="lx-help-icon">04</span><strong>Chat with Us</strong><span>Talk to our care team</span></a></div></section>}{(isHelp || isFaq) && <h2 id="faqs" className="lx-help-faq-heading" style={{scrollMarginTop:24}}>FAQs</h2>}<div className="lx-legal-sections">{policy.sections.map((s,i)=><section key={s[0]} id={isAbout ? s[0].toLowerCase().replace(/[^a-z0-9]+/g,'-') : undefined}><h2>{isHelp ? <>{i+1}. {s[0]}</> : <><span>{i+1}.</span> {s[0]}</>}</h2>{isAbout && i===0 ? <ul className="lx-about-offer-list">{s[1].split("; ").map((item,j)=><li key={j}>{item.replace(/\\.$/,"")}</li>)}</ul> : <p>{s[1]}</p>}</section>)}</div><p className="lx-legal-ending">{policy.ending}</p><nav className="lx-legal-switch" aria-label={isAbout ? "About and policies" : isHelp ? "Help and policies" : "Legal policies"}>{isAbout && <a href="/about">About LogifyX</a>}{isHelp && <a href="/faqs">FAQs</a>}{isFaq && <a href="/help-centre">Help Centre</a>}{isContact && <a href="/help-centre">Help Centre</a>}<a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/refund-policy">Refund Policy</a></nav></main><footer className="lx-legal-footer">© 2027 LOGIFYX. ALL RIGHTS RESERVED.</footer></div>;
}
