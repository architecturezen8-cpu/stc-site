export type CmsFieldType = "text" | "textarea" | "url" | "image";

export type CmsFieldDefinition = {
  key: string;
  label: string;
  type: CmsFieldType;
  help?: string;
};

export type CmsSectionDefinition = {
  key: string;
  label: string;
  type: string;
  fields: CmsFieldDefinition[];
  data: Record<string, string>;
};

export type CmsPageDefinition = {
  slug: string;
  title: string;
  description: string;
  path: string;
  sections: CmsSectionDefinition[];
};

export const CMS_PAGES: CmsPageDefinition[] = [
  {
    slug: "home",
    title: "Home Page",
    description: "The main college landing page",
    path: "/",
    sections: [
      {
        key: "hero",
        label: "Hero",
        type: "hero",
        fields: [
          { key: "eyebrow", label: "Top label", type: "text" },
          { key: "title", label: "Main title", type: "text" },
          { key: "motto", label: "Motto", type: "text" },
          { key: "mottoTranslation", label: "Motto translation", type: "text" },
          { key: "description", label: "Introduction", type: "textarea" },
          { key: "image", label: "Background image", type: "image", help: "Use a local /images path or an HTTPS image URL." },
          { key: "primaryLabel", label: "Primary button", type: "text" },
          { key: "primaryHref", label: "Primary link", type: "url" },
          { key: "secondaryLabel", label: "Secondary button", type: "text" },
          { key: "secondaryHref", label: "Secondary link", type: "url" },
        ],
        data: {
          eyebrow: "Est. 1873 · A Leading Boys' School",
          title: "St. Thomas' College, Matale",
          motto: "Animo et Fide",
          mottoTranslation: "Courage & Faith",
          description: "For over 150 years we have educated generations of young men — in the classroom, on the field and on the parade square. We invite you to discover our college, our community and our heritage.",
          image: "/images/about.jpg",
          primaryLabel: "Apply for Admission",
          primaryHref: "/admissions",
          secondaryLabel: "Discover Our Story",
          secondaryHref: "/history",
        },
      },
      {
        key: "principal",
        label: "Principal's Message",
        type: "split_content",
        fields: [
          { key: "eyebrow", label: "Section label", type: "text" },
          { key: "title", label: "Heading", type: "text" },
          { key: "description", label: "Message", type: "textarea" },
          { key: "secondary", label: "Second paragraph", type: "textarea" },
          { key: "image", label: "Principal image", type: "image" },
          { key: "buttonLabel", label: "Button label", type: "text" },
        ],
        data: {
          eyebrow: "Principal's Message",
          title: "Nurturing every student to reach his fullest potential.",
          description: "For over 150 years, St. Thomas' College has believed that true education is measured not only by results, but by character. We combine strong academics with sport, the arts and service, so that every Thomian leaves our gates as a confident, disciplined and responsible young man.",
          secondary: "I invite you to walk our corridors, hear our choir, and stand at the boundary edge on a Battle of the Golds morning — and feel what makes this place extraordinary.",
          image: "/images/principal.jpg",
          buttonLabel: "Read the full message",
        },
      },
      {
        key: "about",
        label: "About the College",
        type: "feature",
        fields: [
          { key: "eyebrow", label: "Section label", type: "text" },
          { key: "title", label: "Heading", type: "text" },
          { key: "description", label: "Description", type: "textarea" },
          { key: "image", label: "Feature image", type: "image" },
          { key: "buttonLabel", label: "Button label", type: "text" },
        ],
        data: {
          eyebrow: "About Us",
          title: "A Proud Tradition of Excellence Since 1873",
          description: "Founded in 1873, St. Thomas' College, Matale is one of Sri Lanka's leading boys' schools, providing quality education from Grade 6 to the G.C.E. Advanced Level. We are committed to academic excellence, discipline and the all-round development of every student entrusted to our care.",
          image: "/images/about.jpg",
          buttonLabel: "Discover our history",
        },
      },
      {
        key: "news",
        label: "News & Events",
        type: "collection",
        fields: [
          { key: "eyebrow", label: "Section label", type: "text" },
          { key: "title", label: "Heading", type: "text" },
          { key: "buttonLabel", label: "Button label", type: "text" },
        ],
        data: {
          eyebrow: "News & Events",
          title: "Latest News & Events",
          buttonLabel: "View All News",
        },
      },
      {
        key: "academics",
        label: "Academics & Co-Curricular",
        type: "cards",
        fields: [
          { key: "eyebrow", label: "Section label", type: "text" },
          { key: "title", label: "Heading", type: "text" },
          { key: "description", label: "Description", type: "textarea" },
        ],
        data: {
          eyebrow: "Academics & Beyond",
          title: "Our Academic Pathways",
          description: "From Grade 6 to the Advanced Level, our curriculum combines strong classroom teaching with sport, the arts and practical learning — preparing every student for higher education and beyond.",
        },
      },
    ],
  },
  {
    slug: "history",
    title: "History Page",
    description: "The college story and historical timeline",
    path: "/history",
    sections: [
      {
        key: "hero",
        label: "History Hero",
        type: "hero",
        fields: [
          { key: "eyebrow", label: "Top label", type: "text" },
          { key: "title", label: "Page title", type: "text" },
          { key: "description", label: "Introduction", type: "textarea" },
          { key: "image", label: "Background image", type: "image" },
        ],
        data: {
          eyebrow: "St. Thomas' College · Est. 1873",
          title: "Our History",
          description: "Founded on 10 August 1873, St. Thomas' College has served the community of Matale for over 150 years as one of the region's leading boys' schools.",
          image: "/images/hero.jpg",
        },
      },
      {
        key: "timeline",
        label: "Historical Timeline",
        type: "timeline",
        fields: [
          { key: "eyebrow", label: "Section label", type: "text" },
          { key: "title", label: "Heading", type: "text" },
          { key: "description", label: "Introduction", type: "textarea" },
        ],
        data: {
          eyebrow: "Milestones Since 1873",
          title: "The History of the College at a Glance",
          description: "From a church verandah with seventy-five pupils to a college of over two thousand — the defining moments of St. Thomas'.",
        },
      },
      {
        key: "alumni",
        label: "Notable Old Thomians",
        type: "list_old_thomians",
        fields: [
          { key: "eyebrow", label: "Section label", type: "text" },
          { key: "title", label: "Heading", type: "text" },
          { key: "description", label: "Description", type: "textarea" },
        ],
        data: {
          eyebrow: "Old Boys of the College",
          title: "Notable Old Thomians",
          description: "The Matale Old Thomians' Association — founded 1953, revived in 1983 — unites four local and three overseas branches of the college's alumni.",
        },
      },
      {
        key: "legacy",
        label: "College Today & CTA",
        type: "stats_cta",
        fields: [
          { key: "eyebrow", label: "Section label", type: "text" },
          { key: "title", label: "CTA title", type: "text" },
          { key: "description", label: "CTA description", type: "textarea" },
          { key: "buttonLabel", label: "Button label", type: "text" },
          { key: "buttonHref", label: "Button link", type: "url" },
        ],
        data: {
          eyebrow: "The College Today",
          title: "Admissions Open for 2027",
          description: "Applications are now open for the Grade 6 intake. For details and application forms, please contact the college office.",
          buttonLabel: "Apply for 2027",
          buttonHref: "/admissions",
        },
      },
    ],
  },
];

export const SITE_SETTINGS_DEFAULTS = {
  brandName: "St. Thomas' College",
  brandSubline: "Matale · Est. 1873",
  footerDescription:
    "Shaping scholars, athletes, artists and citizens of character in the heart of Matale for over 150 years.",
  phone: "+94 66 222 0173",
  email: "admissions@stcmatale.lk",
  address: "St. Thomas' College, Matale, Sri Lanka",
  officeHours: "Mon – Fri · 7.30 a.m. – 3.30 p.m.",
  admissionsYear: "2027",
  /* v2.9.1.0 — the WHOLE footer becomes settings-backed (one source of
     truth for Admin → Footer and the visual editor's write-through; the
     owner's "footer eke hama ekakma editable + anti-corrupt" request).
     JSON list keys hold {label, href[, icon]} rows. */
  footerExploreHeading: "Explore",
  footerExploreItems: JSON.stringify([
    { label: "Home", href: "/#home" },
    { label: "About Us", href: "/#about" },
    { label: "Academics", href: "/#academics" },
    { label: "Online Resources", href: "/resources" },
    { label: "Co-Curricular", href: "/#cocurricular" },
    { label: "News & Events", href: "/news" },
    { label: "Campus Gallery", href: "/gallery" },
    { label: "Admissions", href: "/admissions" },
    { label: "Contact", href: "/contact" },
  ]),
  footerContactHeading: "Contact",
  footerAdmissionsHeading: "Admissions 2027",
  footerNewsletterText:
    "Applications for Grade 6 and Advanced Level 2027 intake are now open.",
  footerApplyLabel: "Start Application",
  footerApplyHref: "/admissions",
  footerBackToTop: "Back to top",
  footerCopyright: "© 2026 St. Thomas' College · All Rights Reserved",
  footerBottomLinks: JSON.stringify([
    { label: "Admissions Portal", href: "/contact" },
    { label: "Media Archive", href: "/gallery" },
    { label: "Newsroom", href: "/news" },
  ]),
  footerSocials: JSON.stringify([
    { label: "Facebook", href: "https://www.facebook.com/St.ThomasMatale/", icon: "facebook" },
    { label: "Instagram", href: "https://www.instagram.com/stcmum/", icon: "instagram" },
    { label: "X (Twitter)", href: "https://x.com/stcmediaunit", icon: "x" },
    { label: "Media Unit on Facebook", href: "https://www.facebook.com/stcmum/", icon: "facebook" },
  ]),
  schoolLogo: "",
  cadetIntroEnabled: "true",
  cadetIntroHold: "2400",
  /** Admin falcon emblem — a calm white-circle crest shown across Admin Studio. */
  falconImage: "",
  falconScale: "100",
  /** Cadeting preloader defaults — each unit can override these per page. */
  cadetIntroLogo: "",
  cadetIntroLogoScale: "100",
  cadetIntroTagline: "",
  /** Site-wide cinematic preloader — the reference opening. Global knobs
     (v2.9.15.17 — the admin edits the rest through the Desktop/Mobile
     dropdown; the dead old-preloader keys — sizes/bar/sentences/hold/exit/
     progress/whiteCircle — are removed, saves drop them from the blob). */
  sitePreloaderEnabled: "true",
  sitePreloaderLogo: "",
  /* Legacy single-set keys — kept ONLY as migration fallbacks the
     normalizer reads until the per-device values below are saved. */
  sitePreloaderTitle: "St. Thomas' College Matale",
  sitePreloaderMotto: "Animo Et Fide",
  sitePreloaderCircleRing: "true",
  /* Per-device content (v2.9.15.17) — "" on a mobile field follows the
     desktop value; desktop "" falls back to the legacy keys above. */
  sitePreloaderDesktopTitle: "",
  sitePreloaderDesktopMotto: "",
  sitePreloaderDesktopSkip: "true",
  sitePreloaderDesktopRing: "",
  sitePreloaderMobileTitle: "",
  sitePreloaderMobileMotto: "",
  sitePreloaderMobileSkip: "",
  sitePreloaderMobileRing: "",
  /* Stage-2 sizing dials (v2.9.15.18) — "% of the reference size".
     Desktop resolves to "100"; mobile "" follows the desktop dial. */
  sitePreloaderDesktopLogoScale: "100",
  sitePreloaderDesktopCircleScale: "100",
  sitePreloaderDesktopNameScale: "100",
  sitePreloaderDesktopTagScale: "100",
  sitePreloaderMobileLogoScale: "",
  sitePreloaderMobileCircleScale: "",
  sitePreloaderMobileNameScale: "",
  sitePreloaderMobileTagScale: "",
  sitePreloaderFrequency: "session",
  /** Network round loader (slow-navigation ring) — admin on/off switch. */
  routeLoaderEnabled: "true",
  /** Maintenance screen content (v2.8.39.2) — the Apple-style "We'll be
   * back" page. Edited from Admin → Settings → "Maintenance page content",
   * saved through PATCH /api/admin/settings exactly like the preloader keys. */
  siteMaintenanceTitle: "We'll be back soon.",
  siteMaintenanceSubtitle:
    "We're busy upgrading the college systems. Please check back soon.",
  /** Empty → falls back to the identity crest (schoolLogo), then the shield mark. */
  siteMaintenanceLogo: "",
  siteMaintenanceShowSocial: "true",
  /** Social URLs prefilled from the site footer; empty = icon hidden. */
  siteMaintenanceFacebook: "https://www.facebook.com/St.ThomasMatale/",
  siteMaintenanceInstagram: "https://www.instagram.com/stcmum/",
  siteMaintenanceYoutube: "",
  siteMaintenanceThreads: "",
  siteMaintenanceX: "https://x.com/stcmediaunit",
  /** Admin Studio colour theme — cinematic gradient preset. */
  adminTheme: "gold",
  /* v2.9.15.23 — LAUNCH COUNTDOWN TIMER — a preloader-styled full-screen
     countdown shown while the new site is being finished (Admin →
     Preloaders → Launch timer). v2.9.15.26: when the clock rests at
     zeros an Explore pill rises; one click floods the whole stage to
     pure black, the two-line credit settles in ON the black (the admin
     outro's dress — "Project by" over the display-font name), holds
     ~3 s, the black lifts away, then the cinematic preloader plays and
     the site opens normally. The datetime is stored raw (datetime-local)
     and read in the VISITOR's local time. */
  siteLaunchTimerEnabled: "false",
  siteLaunchTimerAt: "",
  siteLaunchTimerTitle: "Launching Soon",
  siteLaunchTimerMessage: "Our new website goes live in",
  siteLaunchTimerCredit: "Project by Sasika Randunuge",
  /* v2.9.15.29 — LAUNCH MUSIC PLAYER — a YouTube playlist that plays on the
     countdown page (mini bar bottom-right, the whole bar is the song button
     that opens the full card). The admin pastes YouTube links in
     Admin → Preloaders; the server resolves each link's title / channel /
     artwork automatically. siteMusicPlaylist holds a JSON array of
     { videoId, title, artist, thumb }. v2.9.15.30 — sound ON is the
     default: the player starts muted (browsers refuse to autoplay sound)
     and fights for it — unmuted autoplay at once when the browser grants
     it, otherwise the first tap/press anywhere on the page brings the
     music. siteMusicMuted="true" keeps it silent until the visitor taps
     the speaker. */
  siteMusicEnabled: "true",
  siteMusicPlaylist: "[]",
  siteMusicVolume: "80",
  siteMusicMuted: "false",
  siteMusicDebug: "true",
  /* v2.9.15.33 — THE WELCOME GATE — the countdown page first shows
     "Welcome" with an Enter button; the Enter press is the visitor's
     first real click, so the radio fades in right there at the exact
     global spot (browsers refuse to autoplay sound, but never a click).
     "false" keeps the old first-tap-anywhere behaviour. */
  siteMusicWelcome: "true",
  /* v2.9.15.23 — SUPPORT TOAST — the Windows-11-style bottom-right
     notification that appears when an upload or action fails across the
     admin studios and portals (v2.9.15.27: the persistent corner pill is
     GONE — its job moved to the Support section at the bottom of every
     profile page, whose WhatsApp / Call / Email lines are edited in
     Admin → Settings → Support & contact). */
  supportWhatsappNumber: "+94 66 222 0173",
  supportCallNumber: "+94 66 222 0173",
  supportEmail: "admissions@stcmatale.lk",
  supportToastTitle: "Something went wrong?",
  supportToastMessage:
    "If it's an error, contact us — we'll help you sort it out.",
};

export function getCmsPageDefinition(slug: string) {
  return CMS_PAGES.find((page) => page.slug === slug);
}

/** A/L stream pages — list-backed sections (teachers + classes). */
const AL_STREAMS: { slug: string; path: string; title: string }[] = [
  { slug: "biological-science", path: "/advanced-level/biological-science", title: "Biological Science" },
  { slug: "physical-science", path: "/advanced-level/physical-science", title: "Physical Science" },
  { slug: "commerce", path: "/advanced-level/commerce", title: "Commerce" },
  { slug: "arts", path: "/advanced-level/arts", title: "Arts" },
];

for (const stream of AL_STREAMS) {
  CMS_PAGES.push({
    slug: `advanced-level-${stream.slug}`,
    title: `A/L — ${stream.title}`,
    description: `${stream.title} stream page — teaching panel and class structure`,
    path: stream.path,
    sections: [
      {
        key: "teachers",
        label: "Teaching Panel",
        type: "list_stream_teachers",
        fields: [],
        data: {},
      },
      {
        key: "classes",
        label: "Class Structure",
        type: "list_stream_classes",
        fields: [],
        data: {},
      },
    ],
  });
}
