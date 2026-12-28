/**
 * Domain of each central activity.
 *
 * iqac_activities has no domain column, so the Consolidated Monthly Sheet looks
 * the domain up here by activity name. Activities that are not listed get their
 * domain from the AI analysis (monthlySheetAnalysis.ts); add a title here to
 * set it by hand.
 */
const TITLES_BY_DOMAIN: Record<string, string[]> = {
    TEC: [
        "Hands-on Classical Ciphers",
        "The Evolution of Cryptography: From Caesar to Quantum",
        "Cyber Forensics Workshop",
        "Advanced Manufacturing, Industry 4.0 & Smart Factories Foundation Programme",
        "Cybersecurity Club Orientation & Awareness Programme",
        "Electric Mobility, Drone & Automation Hackathon",
        "Cyber Hygiene & Digital Safety Awareness Session",
        "Ethical Hacking Fundamentals Workshop",
        "Prototype Development & MVP Bootcamp",
        "Cybersecurity Quiz & Knowledge Challenge",
        "Phishing Awareness & Social Engineering Simulation",
        "Password Security & Authentication Workshop",
        "Network Security Fundamentals Lab",
        "Global Advanced Manufacturing Fellowship, Research & Industry 5.0 Entrepreneurship Programme",
        "Cybersecurity & Digital Safety Foundation Programme",
        "Genomics, Bioinformatics & Molecular Data Analysis Programme",
        "Biotechnology, Bioinformatics & Synthetic Biology Foundation Programme",
        "Blockchain, Web3 & Decentralized Digital Systems Foundation Programme",
        "Web Application Security & OWASP Workshop",
        "Cyber Threat Intelligence & OSINT Challenge",
        "Digital Forensics Investigation Challenge",
        "Capture the Flag (CTF) Cyber Challenge",
        "Malware Analysis & Threat Detection Workshop",
        "Incident Response & Cyber Crisis Simulation",
        "Bug Bounty & Vulnerability Assessment Programme",
        "Cybersecurity Hackathon & Innovation Challenge",
        "WebApps Club Orientation & Web Development Awareness Programme",
        "Global Blockchain Innovation Fellowship, Research & Web3 Entrepreneurship Programme",
        "Cloud Computing & Digital Infrastructure Foundation Programme",
        "Global Cloud Innovation Fellowship, Research & Startup Programme",
        "Cyber Security Exploration (Explorer Level)",
        "Innovation Mindset & Design Thinking Foundation Programme",
        "CyberSecurity Club Orientation",
        "Data Science & Analytics Foundation Programme",
        "AI Productivity Foundation Programme",
        "AgriTech Leadership, Climate-Smart Agriculture & Agribusiness Innovation Programme",
        "Global Data Science Fellowship, Research & Innovation Programme",
        "HTML & Web Page Development Fundamentals Workshop",
        "CSS Styling & Responsive Web Design Workshop",
        "JavaScript Fundamentals & Interactive Web Pages Workshop",
        "Git & GitHub for Web Developers Workshop",
        "UI/UX Design & Website Prototyping Challenge",
        "Frontend Development with React Workshop",
        "Building Responsive Websites Challenge",
        "REST API & Backend Development Workshop",
        "Database Integration for Web Applications Workshop",
        "Full-Stack Web Application Development Bootcamp",
        "AI in Healthcare, Clinical Decision Support & Precision Digital Health Programme",
        "Electronic Health Records, Healthcare Data Analytics & Medical IoT Programme",
        "Robotics & Intelligent Automation Foundation Programme",
        "Drone Technology & Geospatial Systems Foundation Programme",
        "AI, Drone Agriculture & Precision Farming Analytics Programme",
        "Global Drone Innovation Fellowship, Research & Aerospace Entrepreneurship Programme",
    ],
    LCH: [
        "Vedinppu",
        "Workshop on Fabric Selection and Color Theory",
        "Drawing Basics – Composition Principles",
        "Freehand Drawing",
        "Creative Writing Masterclass",
        "The Power of Words: Literature in Media & Entertainment",
        "Traditional Indian Art – Lepakshi Mural or Madubani",
        "Color Theory Applications",
        "KLU Freedom Run",
        "3 Short Films",
        "Collage: Magazine Papers, Mixed Media, etc.",
        "Workshop on Embroidery Models – Work Designs",
        "Theatre Club Orientation & Icebreaker Games",
        "eSports Club Orientation & Community Meet",
        "Weekly Free Fire MAX Tournament",
        "Weekly Call of Duty: Mobile Tournament",
        "Weekly Valorant Tournament",
        "Weekly Tekken 8 Tournament",
        "Fun Friday Custom Room Matches",
        "1v1 & Squad Knockout Challenges",
        "Inter-Department eSports League",
        "Art Club Orientation & Creative Icebreakers",
        "Fashion Club Orientation & Trend Showcase",
        "Dialogue Delivery Challenge",
        "Literature Club Orientation & Book Café",
        "Adventure Club Orientation & Safety Briefing",
        "Handicrafts Club Orientation & Craft Showcase",
        "Casual Gaming Night",
        "Gaming Quiz & eSports Trivia",
        "Gaming Strategy Workshops",
        "Game Patch & Meta Discussion Sessions",
        "Policy Brief Writing Competition",
        "Live Match Watch Parties (Professional Tournaments)",
        "LAN Gaming Festival",
        "Content Creation Challenge (Highlights, Shorts & Reels)",
        "Game Casting & Shoutcasting Workshop",
        "Annual Adventure Expedition",
        "Dance Club Orientation & Open Dance Jam",
        "Dance Awards & Recognition Ceremony",
        "Acrylic Painting Workshop",
        "Annual KL eSports Championship",
        "Open Mic – Singing & Instrumental Performance",
        "Karaoke Night",
        "Vocal Training Workshop",
        "Emergency Response Simulation",
        "Guitar Workshop",
        "Keyboard & Piano Workshop",
        "Drums & Percussion Workshop",
        "Indian Classical Music Workshop",
        "Western Music Workshop",
        "Band Jam Session",
        "Fabric Painting Workshop",
    ],
    ESO: [
        "The Journey of Self-Discovery",
        "Drive on Dropout Students Identification and Re-Enrolment",
        "World Population Day – July 11",
        "Basic Education Quiz Competition",
        "Constitution & Governance Workshop",
        "Public Policy Case Study Discussion Series",
        "Policy Research Methodology Workshop",
        "Youth Parliament & Legislative Debate",
        "Policy Analysis Challenge",
        "Model Legislative Assembly Simulation",
        "Public Budget & Fiscal Policy Workshop",
        "Sustainable Agriculture Awareness Programme",
        "Village Immersion & Community Orientation Programme",
        "Rural Innovation & Agri-Entrepreneurship Project",
        "Community Health Awareness Programme",
        "Public Administration & Civil Services Seminar",
        "Government Officer & Policy Expert Interaction",
        "Community Policy Consultation Drive",
        "Data-Driven Public Policy Workshop",
        "Civic Leadership & Electoral Literacy Campaign",
        "Public Policy Hackathon",
        "Citizenship & Constitutional Values Programme",
        "Good Governance & Civic Leadership Project",
        "Community Engagement & Service Learning Foundation Programme",
        "Village Resource Mapping & Community Profiling",
        "Inter-University Youth Policy Conclave",
        "Government Institution Study Visit",
        "Road Safety Awareness Campaign",
        "Ethics, Values & Character Development Workshop",
        "Bhagavad Gita & Universal Wisdom Discussion Circle",
        "Personality Development through Spiritual Intelligence Workshop",
        "Inspirational Speaker & Spiritual Leader Interaction",
        "Community Development Capstone Project",
        "Spiritual Literature Reading Challenge",
        "Adult Literacy & Learning Support Programme",
        "Digital Literacy for Rural Communities",
    ],
    IIE: [
        "Idea Validation & Problem Discovery Programme",
        "Business Model Canvas & Startup Planning Programme",
        "Startup Incubation & Mentorship Programme",
        "Entrepreneurship Development & Business Registration Programme",
        "Startup Pitching & Investor Readiness Programme",
        "Innovation Challenge & National Hackathon Programme",
        "Governance Innovation Ideathon",
        "Startup Accelerator & Venture Growth Programme",
        "SDG Policy Design Competition",
    ],
    HWB: [
        "Beginner Running Workshop",
        "Endurance Run Training Session",
        "Speed & Interval Training Workshop",
        "Running Technique & Biomechanics Workshop",
        "Strength & Conditioning for Runners",
        "Recovery & Injury Prevention Clinic",
        "Campus Mini Marathon",
        "Spiritual Science Club Orientation & Introduction to Indian Knowledge Systems",
        "SafeLife Club Orientation & Safety Awareness",
        "Beginner Yoga Workshop",
        "Surya Namaskar Practice Session",
        "Pranayama & Breathing Techniques Workshop",
        "Speedrun & Challenge Events",
        "Meditation & Mindfulness Session",
        "Flexibility & Mobility Yoga Workshop",
        "Strength & Balance Yoga Session",
        "Stress Management Through Yoga",
        "Yoga for Academic Performance & Exam Wellness",
        "Basic First Aid Workshop",
        "CPR & AED Demonstration",
        "Fire Safety & Evacuation Drill",
        "Meditation & Mindfulness Practice Workshop",
        "Disaster Preparedness Workshop",
        "Yoga Philosophy & Conscious Living Session",
        "Blood Donation & Organ Donation Awareness",
        "Science of Meditation Seminar",
        "Mental Health First Aid Session",
        "Stress Management through Mindfulness Workshop",
        "Disaster Preparedness Foundation Programme",
        "Annual Campus Safety Summit",
    ],
    WDC: [
        "Digital Literacy Program",
        "Seminar on Women Rights",
    ],
};

/** Ignores case, punctuation, accents and "&" vs "and" so small typing differences still match. */
const normalize = (title: string) =>
    title
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/&/g, " and ")
        .replace(/programme/g, "program")
        .replace(/colour/g, "color")
        .replace(/[^a-z0-9]+/g, "");

const ENTRIES = Object.entries(TITLES_BY_DOMAIN).flatMap(([domain, titles]) =>
    titles.map((title) => ({ key: normalize(title), domain }))
);
const EXACT = new Map(ENTRIES.map((e) => [e.key, e.domain]));

/** Share of two-letter pairs the names have in common (0 to 1). */
function similarity(a: string, b: string): number {
    if (a.length < 2 || b.length < 2) return 0;
    const pairs = new Map<string, number>();
    for (let i = 0; i < a.length - 1; i++) {
        const p = a.slice(i, i + 2);
        pairs.set(p, (pairs.get(p) ?? 0) + 1);
    }
    let shared = 0;
    for (let i = 0; i < b.length - 1; i++) {
        const p = b.slice(i, i + 2);
        const left = pairs.get(p) ?? 0;
        if (left > 0) { shared++; pairs.set(p, left - 1); }
    }
    return (2 * shared) / (a.length + b.length - 2);
}

// High enough that only typos match, not a different activity.
const TYPO_THRESHOLD = 0.88;

/** Distinct words of a name, using the same spelling rules as normalize(). */
const wordsOf = (title: string) =>
    new Set(title.split(/[^\p{L}\p{N}]+/u).map(normalize).filter((w) => w && w !== "and" && w !== "the" && w !== "of"));

const ENTRY_WORDS = Object.entries(TITLES_BY_DOMAIN).flatMap(([domain, titles]) =>
    titles.map((title) => ({ words: wordsOf(title), domain }))
);
const MIN_SHORT_NAME_WORDS = 3;
// Words that say what kind of event it is, not what it is about.
const GENERIC_WORDS = wordsOf(
    "club orientation awareness programme workshop session event activity challenge training introduction foundation basics competition"
);

/**
 * Domain when the name is a shortened listed title, e.g. "Phishing Awareness
 * Simulation" for "Phishing Awareness & Social Engineering Simulation". Null if
 * it is too short to tell, or fits titles of different domains.
 */
function shortenedTitleDomain(title: string): string | null {
    const words = [...wordsOf(title)];
    if (words.length < MIN_SHORT_NAME_WORDS || words.every((w) => GENERIC_WORDS.has(w))) return null;
    const domains = new Set(ENTRY_WORDS.filter((e) => words.every((w) => e.words.has(w))).map((e) => e.domain));
    return domains.size === 1 ? [...domains][0] : null;
}

/** Domain from the list above, or null when the activity is not in it. */
export function centralActivityDomain(title: string): string | null {
    const key = normalize(title);
    if (!key) return null;
    const listed = EXACT.get(key) ?? shortenedTitleDomain(title);
    if (listed) return listed;

    let best: { score: number; domain: string | null } = { score: 0, domain: null };
    for (const e of ENTRIES) {
        const score = similarity(key, e.key);
        if (score > best.score) best = { score, domain: e.domain };
    }
    return best.score >= TYPO_THRESHOLD ? best.domain : null;
}
