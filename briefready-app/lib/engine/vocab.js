/* BriefReady engine · vocab.js
 * Every word list the engine uses lives here, in plain data, so reviewers can
 * read exactly what the tool recognises. Nothing here is hidden in a model.
 */
(function () {
  'use strict';
  const BR = (globalThis.BR = globalThis.BR || {});

  const DELIVERABLES = [
    { re: /\b(?:e-?commerce(?:\s+(?:web\s?)?(?:site|store|shop|website))?|online\s+(?:store|shop)|web\s?shop)\b/gi, label: 'E-commerce store', type: 'web' },
    { re: /\bportfolio\s+(?:web\s?site|site)\b/gi, label: 'Portfolio website', type: 'web' },
    { re: /\blanding\s+pages?\b/gi, label: 'Landing page', type: 'web' },
    { re: /\b(?:web\s?app(?:lication)?|web[- ]based\s+(?:app|tool|platform|system)|saas|portal)\b/gi, label: 'Web application', type: 'app' },
    { re: /\b(?:mobile\s+app(?:lication)?|ios\s+app|android\s+app|iphone\s+app|app\s+for\s+(?:ios|android))\b/gi, label: 'Mobile app', type: 'app' },
    { re: /\b(?:web\s?sites?|web\s+site|web\s?pages?|wordpress\s+site)\b/gi, label: 'Website', type: 'web' },
    { re: /\b(?:logo|brand\s+identity|brand\s+guidelines|style\s+guide|branding\s+(?:package|kit))\b/gi, label: 'Branding / logo', type: 'brand' },
    { re: /\b(?:chat\s?bot|browser\s+extension|chrome\s+extension|plugin|rest\s+api|api)\b/gi, label: 'Software component', type: 'app' },
    { re: /\b(?:game|dashboard\s+app|automation|script|bot)\b/gi, label: 'Software tool', type: 'app' },
    { re: /\b(?:pitch\s+deck|presentation|brochure|flyer|poster|business\s+cards?|packaging|social\s+media\s+(?:posts|graphics|kit))\b/gi, label: 'Design collateral', type: 'brand' },
    { re: /\b(?:promo\s+video|explainer\s+video|video|animation)\b/gi, label: 'Video / animation', type: 'other' },
    { re: /\b(?:newsletter|email\s+template)s?\b/gi, label: 'Email template', type: 'other' }
  ];

  const FEATURES = [
    { re: /\bcontact\s+form\b/gi, label: 'Contact form' },
    { re: /\b(?:online\s+orders?|order\s+online|online\s+ordering|pre-?orders?)\b/gi, label: 'Online ordering' },
    { re: /\b(?:log\s?in|login|sign[- ]?up|sign[- ]?in|registration|(?:user|customer|client|shopper|member)s?\s+accounts?|authentication|user\s+profiles?)\b/gi, label: 'User accounts / login' },
    { re: /\b(?:online\s+(?:prepaid\s+)?payments?|prepaid\s+payments?|payment\s+(?:gateway|integration|processing)|accept\s+payments?|checkout)\b/gi, label: 'Online payments' },
    { re: /\border\s+confirmations?(?:\s+e-?mails?)?\b|\bconfirmation\s+e-?mails?\b/gi, label: 'Order confirmation emails' },
    { re: /\border\s+history\b|\b(?:view|track)\s+(?:past\s+)?orders?\b/gi, label: 'Order history' },
    { re: /\b(?:discount|promo|coupon)\s+codes?\b|\bcoupons?\b/gi, label: 'Discount codes' },
    { re: /\breturns?\s+(?:policy|and\s+refunds?|or\s+exchanges?)\b|\brefund\s+policy\b/gi, label: 'Returns / refund policy' },
    { re: /\bfilter(?:ing)?\s+(?:by\s+)?(?:category|categories|price|products?)\b|\bproduct\s+filters?\b/gi, label: 'Product filtering' },
    { re: /\b(?:shopping\s+cart|cart)\b/gi, label: 'Shopping cart' },
    { re: /\b(?:booking|appointment|reservation|scheduling)s?\b/gi, label: 'Booking / scheduling' },
    { re: /\b(?:admin\s+(?:panel|dashboard|area|login)|cms|content\s+management)\b/gi, label: 'Admin panel / CMS' },
    { re: /\b(?:administrator|admin)\b[^.\n]{0,60}\b(?:add|edit|update|manage|remove)\s+(?:products?|orders?|inventory|stock)\b/gi, label: 'Product management (admin)' },
    { re: /\bdashboards?\b/gi, label: 'Dashboard' },
    { re: /\bblog\b/gi, label: 'Blog' },
    { re: /\b(?:newsletter\s+(?:sign[- ]?up|signup|subscription|form)|mailing\s+list|email\s+subscriptions?)\b/gi, label: 'Newsletter sign-up' },
    { re: /\b(?:live\s+chat|chat\s?bot|whatsapp\s+(?:button|chat|integration))\b/gi, label: 'Chat' },
    { re: /\b(?:multi-?lingual|multiple\s+languages|multi-?language|translations?|bilingual)\b/gi, label: 'Multiple languages' },
    { re: /\bseo\b/gi, label: 'SEO' },
    { re: /\b(?:google\s+analytics|analytics|tracking\s+pixel)\b/gi, label: 'Analytics' },
    { re: /\b(?:responsive|mobile[- ]friendly|mobile[- ]first|works?\s+on\s+(?:mobile|phones?)|(?:desktop|computer)\s+and\s+(?:mobile|phone|tablet)s?(?:\s+browsers?)?|(?:mobile|phone|tablet)s?\s+and\s+desktop(?:\s+browsers?)?|desktop\s+and\s+mobile\s+browsers?)\b/gi, label: 'Mobile-friendly / responsive' },
    { re: /\bsocial\s+media\s+(?:links?|integration|feeds?|buttons?|sharing)\b/gi, label: 'Social media links' },
    { re: /\b(?:image\s+|photo\s+)?gallery\b/gi, label: 'Gallery' },
    { re: /\b(?:testimonials?|reviews?|ratings?)\b/gi, label: 'Testimonials / reviews' },
    { re: /\b(?:google\s+maps?|map\s+(?:embed|integration)|store\s+locator)\b/gi, label: 'Map' },
    { re: /\b(?:push\s+notifications?|email\s+notifications?|notifications?|email\s+alerts?)\b/gi, label: 'Notifications' },
    { re: /\b(?:file|image|document)\s+uploads?\b|\bupload\s+(?:files?|images?|documents?|photos?)\b/gi, label: 'File upload' },
    { re: /\b(?:export\s+(?:to\s+)?(?:pdf|csv|excel)|download\s+reports?|pdf\s+export)\b/gi, label: 'Export' },
    { re: /\b(?:search\s+(?:bar|function(?:ality)?|feature|box)|searchable)\b/gi, label: 'Search' },
    { re: /\b(?:product\s+catalog(?:ue)?|inventory|stock\s+management)\b/gi, label: 'Product catalogue / inventory' },
    { re: /\b(?:user\s+roles?|permissions?|role[- ]based)\b/gi, label: 'User roles / permissions' },
    { re: /\bdark\s+mode\b/gi, label: 'Dark mode' },
    { re: /\b(?:comments?\s+section|commenting)\b/gi, label: 'Comments' },
    { re: /\bfaq\b/gi, label: 'FAQ' }
  ];

  const NEGATION_BEFORE = /\b((?:no|not|without|never|exclude|excluding|skip|avoid|drop|omit|forget|(?:don|doesn|didn|won|wouldn|shouldn|couldn|mustn|isn|aren)'?t|can'?t|(?:do(?:es)?|will|would|should|could|can|must)\s+not|cannot|leave\s+out|rule\s+out|instead\s+of|rather\s+than|nothing\s+like))\b([^.;,\n]{0,28})$/i;
  const POSITIVE_INTENT_BREAK = /\b(?:need|want|require|must|should|but|however|still|also|so)\b/i;
  const AUX_NEGATION = /^(?:(?:don|doesn|didn|won|wouldn|shouldn|couldn|mustn|isn|aren)'?t|can'?t|(?:do(?:es)?|will|would|should|could|can|must)\s+not|cannot)$/i;
  function isNegatedBefore(slice) {
    const m = NEGATION_BEFORE.exec(slice);
    if (!m) return null;
    const negWord = m[1];
    const tail = m[2] || '';
    if (POSITIVE_INTENT_BREAK.test(tail)) {
      if (AUX_NEGATION.test(negWord) && /^\s+(?:need|want|require|must|should)\b/i.test(tail)) {
        return m;
      }
      return null;
    }
    return m;
  }

  const TECH = [
    'WordPress', 'WooCommerce', 'Shopify', 'Wix', 'Squarespace', 'Webflow', 'Magento', 'Drupal', 'Joomla',
    'React Native', 'React', 'Next.js', 'Vue', 'Angular', 'Svelte', 'Flutter', 'SwiftUI', 'Kotlin',
    'Django', 'Flask', 'Laravel', 'Node.js', 'Express.js', 'PHP', 'Python', 'Ruby on Rails', 'Java', '.NET',
    'Firebase', 'Supabase', 'MongoDB', 'PostgreSQL', 'MySQL', 'Stripe', 'PayPal', 'Razorpay',
    'Figma', 'Tailwind', 'Bootstrap', 'HTML', 'CSS', 'JavaScript', 'TypeScript'
  ];
  const EXCLUSIVE_PLATFORMS = ['WordPress', 'Shopify', 'Wix', 'Squarespace', 'Webflow', 'Magento', 'Drupal', 'Joomla'];

  const HOSTING_PROVIDERS = /\b(?:aws|amazon\s+web\s+services|vercel|netlify|heroku|godaddy|namecheap|digitalocean|cloudflare|bluehost|hostinger|siteground|azure|google\s+cloud)\b/gi;
  const HOSTING_OWNED = /\b(?:already\s+)?(?:have|own|bought|purchased|registered)\s+(?:a\s+|the\s+|our\s+|my\s+)?(?:web\s+)?(?:hosting|domain(?:\s+name)?)\b|\b(?:hosting|domain(?:\s+name)?)\s+(?:is\s+)?(?:already\s+)?(?:sorted|ready|bought|purchased|registered|included|provided)\b/gi;
  const HOSTING_MENTION = /\b(?:hosting|domain(?:\s+name)?)\b/gi;

  const VAGUE = [
    { re: /\bas\s+soon\s+as\s+possible\b|\basap\b|\bat\s+the\s+earliest\b|\bright\s+away\b|\bimmediately\b|\bin\s+no\s+time\b|\byesterday\b/gi, cat: 'Deadline' },
    { re: /\b(?:fast|quick|speedy|rapid)\s+(?:turn-?around|delivery|build|launch|start)\b|\burgent(?:ly)?\b|\bquick(?:ly)?\b|\bsoon\b|\brush(?:ed)?\b|\bshort\s+(?:time|notice|deadline)\b|\btight\s+(?:deadline|timeline|schedule)\b|\bfast\b(?!\s*[- ]?(?:load|loading|perform|website|site|app))/gi, cat: 'Deadline' },
    { re: /\b(?:cheap(?:ly|est)?|affordable|low[- ]cost|inexpensive|low\s+budget|tight\s+budget|small\s+budget|limited\s+budget|flexible\s+budget|reasonable\s+(?:price|rate|cost|budget)|not\s+too\s+expensive|cost[- ]effective|budget[- ]friendly)\b/gi, cat: 'Budget' },
    { re: /\b(?:modern|clean|sleek|nice(?:[- ]looking)?|beautiful|pretty|attractive|good[- ]looking|(?:looks?|looking)\s+good|professional(?:[- ]looking)?(?!\s+(?:services?|photograph\w*|network|development|training|bod(?:y|ies)|association))|polished|fancy|cool|elegant|stylish|minimal(?:ist(?:ic)?)?|premium|creative|unique|eye[- ]catching|engaging|wow|trendy|fresh|catchy|high[- ]end|luxur(?:y|ious)|corporate|playful)\b/gi, cat: 'Design' },
    { re: /\b(?:user[- ]friendly|intuitive|easy[- ]to[- ]use|easy\s+to\s+(?:use|navigate)|simple|straightforward|seamless|smooth)\b/gi, cat: 'Usability' },
    { re: /\b(?:fast|speedy)[- ](?:loading|load|performance|website|site|app)\b|\bload(?:s|ing)?\s+(?:fast|quickly)\b|\bhigh[- ]performance\b|\bscalable\b|\brobust\b|\bsecure\b|\boptimi[sz]ed\b|\bcutting[- ]edge\b|\bstate[- ]of[- ]the[- ]art\b|\bfuture[- ]proof\b|\blatest\s+(?:technology|tech|tools)\b|\bbest\s+practices\b|\bhigh[- ]quality\b|\btop[- ]notch\b|\bworld[- ]class\b/gi, cat: 'Technical' },
    { re: /\b(?:some|a\s+few|several|many|a\s+couple\s+of|various|multiple|lots\s+of|a\s+bunch\s+of|a\s+number\s+of)\s+(?:[a-z-]+\s+)?(?:pages?|sections?|features?|products?|items?|screens?|forms?|images|photos|videos|articles|posts|languages|integrations|options|functions?|tools?|reports?|users|categories|templates|animations|effects)\b/gi, cat: 'Scope' },
    { re: /\band\s+so\s+on\b|\band\s+more\b|\band\s+stuff\b|\band\s+things\b|\band\s+all\b|\betc\b\.?|\bthe\s+usual\b|\ball\s+the\s+usual\b|\bsomething\s+(?:basic|like\s+that)\b|\bbasic\b|\bstandard\s+(?:features|stuff|pages)\b|\beverything\b|\bfull(?:y)?[- ]featured\b|\bany\s+other\b/gi, cat: 'Scope' }
  ];

  const VAGUE_REASON = {
    Deadline: (t) => '\u201C' + t + '\u201D gives no date or timeframe, so \u201Cdone in time\u201D cannot be checked.',
    Budget: (t) => '\u201C' + t + '\u201D gives no amount, so scope cannot be sized to it.',
    Design: (t) => '\u201C' + t + '\u201D is a matter of taste: two people can picture different results.',
    Usability: (t) => '\u201C' + t + '\u201D has no test: who must find it easy, and to do what?',
    Technical: (t) => '\u201C' + t + '\u201D has no measurable target.',
    Scope: (t) => '\u201C' + t + '\u201D does not say how many or which ones.'
  };

  const URGENCY_SOFT = /\b(?:fast|quick|quickly|soon|asap|urgent|urgently|rush|rushed|immediately|right away)\b/i;

  const WEEKDAY = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday';
  const NUMW = 'a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|\\d{1,3}';
  const RELATIVE = [
    { re: new RegExp('\\b(?:by\\s+|before\\s+|on\\s+|this\\s+|next\\s+|coming\\s+)(?:' + WEEKDAY + ')\\b', 'gi'), kind: 'relative' },
    { re: /\b(?:today|tonight|tomorrow|day\s+after\s+tomorrow|this\s+(?:week|weekend|month|year|quarter)|next\s+(?:week|weekend|month|year|quarter)|end\s+of\s+(?:the\s+)?(?:day|week|month|year|quarter)|eod|eow|eom|start\s+of\s+(?:next\s+)?(?:week|month|year))\b/gi, kind: 'relative' },
    { re: new RegExp('\\b(?:within|in|over|after)\\s+(?:the\\s+next\\s+)?(?:about\\s+|around\\s+|roughly\\s+)?(?:' + NUMW + ')(?:\\s*(?:-|to)\\s*(?:' + NUMW + '))?\\s+(?:business\\s+|working\\s+)?(?:days?|weeks?|fortnights?|months?)\\b', 'gi'), kind: 'duration' },
    { re: /\b(?:couple\s+of|few)\s+(?:days|weeks|months)\b|\b(?:a\s+)?fortnight\b/gi, kind: 'duration' },
    { re: new RegExp('\\b(?:' + NUMW + ')[- ](?:business[- ]|working[- ])?(?:day|week|month)s?[- ](?:turn-?around|deadline|timeline|timeframe|time\\s?frame|delivery|project|sprint)\\b', 'gi'), kind: 'duration' },
    { re: /\bq[1-4]\b(?:\s+(?:of\s+)?\d{4})?/gi, kind: 'quarter' },
    { re: /\b(?:early|mid|late|end\s+of)[- ](?:spring|summer|autumn|fall|winter)\b|\b(?:spring|summer|autumn|fall|winter)\b(?=\s+(?:launch|release|deadline|season))/gi, kind: 'season' },
    { re: /\b(?:before|by|around|near)\s+(?:the\s+)?(?:diwali|christmas|holidays?|new\s+year|black\s+friday|easter|eid|ramadan|summer|festival|season)\b/gi, kind: 'event' }
  ];

  const CAT_QUESTIONS = {
    Design: (terms) => 'You described the look as ' + terms + '. Can you share 2\u20133 example sites or designs you like (and one you dislike), plus any brand colours or fonts?',
    Usability: (terms) => 'You asked for it to be ' + terms + '. Who will use it, and which task must be easy for them?',
    Technical: (terms) => 'What measurable target counts as ' + terms + '? (for example: loads in under 3 seconds on mobile, supports 1,000 users)',
    Budget: () => 'What is the budget, as a number or a range, and is it fixed?',
    Deadline: () => 'What is the exact delivery date, and are there milestone dates before it?'
  };

  BR.vocab = { DELIVERABLES, FEATURES, NEGATION_BEFORE, isNegatedBefore, TECH, EXCLUSIVE_PLATFORMS, HOSTING_PROVIDERS, HOSTING_OWNED, HOSTING_MENTION, VAGUE, VAGUE_REASON, URGENCY_SOFT, RELATIVE, CAT_QUESTIONS };
})();
