import type { Tool } from './tools';

export interface Link {
  label: string;
  href: string;
}

/** One floor of the 3D architecture drawing, from what people touch down to where the data lives. */
export interface Layer {
  name: string;
  does: string;
  tools: Tool[];
}

export interface Details {
  role: string;
  /** Top to bottom. */
  layers: Layer[];
  /** Used to build or ship it, but not a floor of the drawing. */
  also?: Tool[];
}

export interface Project {
  /** Its own address, #slug: its panel shows the whole building process (Journey.tsx). */
  slug?: string;
  name: string;
  meta: string;
  title: string;
  text: string;
  result?: string;
  /** Clip and still in /assets/work, without the extension. SENSID and the servers have none: they get a drawing. */
  media?: string;
  device: 'phone' | 'tablet' | 'scanner' | 'server';
  /** For a server: what the app asks, and what comes back. */
  calls?: [string, string][];
  /** What the clip shows, for people who can't see it. */
  shows: string;
  links?: Link[];
  details?: Details;
}

export const projects: Project[] = [
  {
    name: 'KAIROS Mobile',
    meta: 'Sensoft · Flutter, BLoC, Firebase · iOS and Android · In production',
    title: 'A school in your pocket.',
    text: 'KAIROS is a school management platform. Its mobile app was an old Ionic project, so I rebuilt it in Flutter in about six months. Students, parents and teachers can now check grades, schedules, attendance and fees, and students carry their virtual card on their phone.',
    result: 'used by about a dozen schools in many countries in West Africa, including IAM, BEM, Sup de Co, ESMT and Rose Dieng.',
    media: 'work/kairos-mobile',
    device: 'phone',
    shows: 'KAIROS Mobile: a student’s home page, grades and weekly schedule',
    links: [
      { label: 'App Store', href: 'https://apps.apple.com/sn/app/kairos-mobile/id1663835292' },
      { label: 'Google Play', href: 'https://play.google.com/store/apps/details?id=io.ionic.kairosMobileApp' },
    ],
    details: {
      role: 'My main project at Sensoft. I rebuilt the app in Flutter and take care of it today.',
      layers: [
        { name: 'Screens', does: 'Students, parents and teachers each get their own home page. BLoC keeps each screen’s state apart from its layout.', tools: ['flutter', 'dart'] },
        { name: 'Business rules', does: 'Clean Architecture: grades, schedules, attendance and fees are separate features, each with its own rules.', tools: ['dart'] },
        { name: 'Data and services', does: 'Talks to the server and remembers what it can on the phone. Firebase delivers notifications.', tools: ['dart', 'firebase'] },
        { name: 'KAIROS platform', does: 'The existing school platform, where grades, schedules and fees are kept. The app connects to the school you choose.', tools: [] },
      ],
    },
  },
  {
    name: 'KAIROS Admin Tablet',
    meta: 'Sensoft · Flutter, SQLite, Firebase · Android tablets · Launching soon at IAM',
    title: 'One tablet, several classrooms.',
    text: 'The tablet sits at the door. Students and teachers scan a QR code, and it marks them present or late. The hard part was running several rooms at once: each has its own classes, its own check-in window, and news banners that must appear only when the room is quiet.',
    result: 'one screen that always knows which room needs what, and keeps attendance on the tablet if the connection drops.',
    media: 'work/kairos-admin-tablet',
    device: 'tablet',
    shows: 'KAIROS Admin Tablet: students check in and join the attendance list of their room',
    details: {
      role: 'I built the tablet app at Sensoft, from the screens to the offline storage.',
      layers: [
        { name: 'Screens', does: 'Made for a tablet at the door: a QR check-in, the attendance list of each room, and news banners.', tools: ['flutter', 'dart'] },
        { name: 'Business rules', does: 'Decides who is present or late, which class each room is waiting for, and when banners may appear.', tools: ['dart'] },
        { name: 'Offline storage', does: 'If the connection drops, check-ins wait here, on the tablet.', tools: ['sqlite'] },
        { name: 'Connection', does: 'Sends the waiting check-ins in the background once the network is back, and receives notifications.', tools: ['dart', 'firebase'] },
        { name: 'KAIROS platform', does: 'The existing school platform, which gives the rooms, classes and schedules and receives the attendance.', tools: [] },
      ],
      also: ['android'],
    },
  },
  {
    name: 'iveez',
    meta: 'Freelance · Ionic, Angular, Firebase · iOS and Android · On both stores',
    title: 'Shop, eat and book a room in one app.',
    text: 'iveez is a marketplace in three parts: shops, restaurants and hotels. People buy a product, order a dish or book a room, and businesses publish what they offer. I designed it, built it and launched it as a freelancer, then kept improving it for years.',
    media: 'work/iveez-app',
    device: 'phone',
    shows: 'The iveez app: products for sale, a cart and its order, dishes, and hotel rooms',
    links: [
      { label: 'App Store', href: 'https://apps.apple.com/sn/app/iveez/id1638195131' },
      { label: 'Google Play', href: 'https://play.google.com/store/apps/details?id=com.iveez.app' },
    ],
    details: {
      role: 'Freelance project. I designed the app, built it and launched it on both stores.',
      layers: [
        { name: 'Screens', does: 'One codebase for iPhone and Android, in English and French.', tools: ['ionic', 'angular'] },
        { name: 'Marketplaces', does: 'Shops, restaurants and hotels, each with its own search, cart or bookings.', tools: ['angular', 'typescript'] },
        { name: 'Maps', does: 'Shows where a product or a place is.', tools: ['maps'] },
        { name: 'Cloud', does: 'Runs behind the app and keeps its data.', tools: ['firebase'] },
      ],
      also: ['figma', 'postman'],
    },
  },
  {
    name: 'SENSID',
    meta: 'Sensoft · Native Android, Kotlin and Java · In production with a client',
    title: 'From ID card to finished record in one scan.',
    text: 'SENSID reads ID cards, passports and driving licences with a dedicated scanner, then exports or prints the result. It grew out of an earlier product, Print-R. I work on the Android app, including the offline mode that lets teams keep scanning without a connection.',
    device: 'scanner',
    shows: 'Illustration: a beam of light reads an ID card and fills in a record',
  },
  {
    name: 'KAIROS Go',
    meta: 'Sensoft · Flutter, BLoC, offline-first · In development',
    title: 'KAIROS, made lighter.',
    text: 'A simpler version for schools below university level, bringing parents, teachers and school directors into one app. Besides building the mobile app, I have stepped in as product owner and tech lead: shaping the architecture, writing technical specs and coordinating tasks with the other developers.',
    media: 'work/kairos-go',
    device: 'phone',
    shows: 'KAIROS Go: a school’s classes, payments and messages',
    details: {
      role: 'I build the mobile app at Sensoft with another developer, and have stepped in as product owner and tech lead.',
      layers: [
        { name: 'Screens', does: 'One app with a separate space for school directors, teachers and parents, in French and English.', tools: ['flutter', 'dart'] },
        { name: 'Business rules', does: 'Clean Architecture: classes, payments, homework and messages are separate features, each with its own rules.', tools: ['dart'] },
        { name: 'Offline support', does: 'Some parts keep their data on the phone, so they still open without a connection. Profile changes wait and are sent later.', tools: ['dart'] },
        { name: 'Live connection', does: 'Messages arrive in real time. Firebase delivers notifications when the app is closed.', tools: ['dart', 'firebase'] },
        { name: 'KAIROS Go server', does: 'Keeps the schools’ data. I write technical specs for it and coordinate with the other developers.', tools: [] },
      ],
    },
  },
  {
    name: 'RV-ACD Mobile',
    meta: 'Volunteer project · Flutter, BLoC, Laravel, Firebase · iOS and Android',
    title: 'News, events and membership in one app.',
    text: 'A mobile app for a Senegalese political party. People can join, follow news and events, and get notifications in French, English or Arabic. The team approves members and publishes from the same app. I built the app and its backend, first with Spring Boot, then again with Laravel.',
    media: 'work/rv-mobile',
    device: 'phone',
    shows: 'RV-ACD Mobile, with invented people and events: home page, events and admin area',
    details: {
      role: 'Volunteer project. I designed the architecture and built the app and its backend.',
      layers: [
        { name: 'Screens', does: 'What people see and touch. BLoC keeps each screen’s state apart from its layout.', tools: ['flutter', 'dart'] },
        { name: 'Business rules', does: 'Clean Architecture: each feature has its own rules, which know nothing about screens or servers.', tools: ['dart'] },
        { name: 'Data and services', does: 'Talks to the server. Firebase stores the news articles, delivers notifications and confirms phone numbers by SMS.', tools: ['dart', 'firebase'] },
        { name: 'API', does: 'Accounts, members, events, publications and roles. First built with Spring Boot, then rebuilt in Laravel with the same answers.', tools: ['laravel', 'php'] },
        { name: 'Database', does: 'Where accounts, members, events and publications are stored.', tools: ['mysql'] },
      ],
      also: ['spring', 'java', 'actions', 'postman'],
    },
  },
  {
    name: 'RV-ACD Backend',
    meta: 'Volunteer project · Laravel, MySQL, Firebase · Online',
    title: 'The server behind the app.',
    text: 'It handles accounts, members, events, news and notifications for RV-ACD Mobile. I first built it with Spring Boot and PostgreSQL. The web hosting couldn’t run Java, so I rebuilt it in Laravel. To keep the app working, I recorded the first version’s answers and tested the new one against them.',
    result: 'the new server is online, and GitHub Actions publishes every update.',
    device: 'server',
    calls: [['Sign in', 'Token sent'], ['Read the news', 'Articles sent'], ['Join an event', 'Place booked']],
    shows: 'Illustration: requests from the app go down through a server rack, one unit per layer, and come back answered',
    details: {
      role: 'Volunteer project. I designed and built both versions, first in Spring Boot, then in Laravel.',
      layers: [
        { name: 'API', does: 'Receives each request from the app, checks it and sends the answer.', tools: ['laravel', 'php'] },
        { name: 'Security', does: 'A signed token (JWT) says who is asking. Roles decide what members, moderators and admins can do.', tools: ['laravel'] },
        { name: 'Business rules', does: 'Sign-up, member approval, events and articles, each in its own service.', tools: ['php'] },
        { name: 'Notifications', does: 'Sends news to phones and confirms phone numbers, through Firebase.', tools: ['firebase'] },
        { name: 'Database', does: 'Where accounts, members, events and articles are stored.', tools: ['mysql'] },
      ],
      also: ['spring', 'java', 'postgres', 'docker', 'actions', 'postman'],
    },
  },
  {
    name: 'Systalink Backend',
    meta: 'Systalink · Spring Boot, Spring Security, PostgreSQL · March to May 2025',
    title: 'Staff management, from the database up.',
    text: 'Systalink planned an internal platform in three parts: staff, projects and documents. In two months I built the server for the first part, staff management. I designed the database, protected access with Spring Security and JWT, and tested it with JUnit and MockMvc.',
    device: 'server',
    calls: [['Sign in', 'Token sent'], ['Open a record', 'Access checked'], ['Save a change', 'Stored']],
    shows: 'Illustration: requests go down through a server rack, one unit per layer, and come back answered',
    details: {
      role: 'Contract at Systalink. I built the server for staff management, the first of three planned parts.',
      layers: [
        { name: 'API', does: 'Receives each request and sends the answer, following the MVC pattern.', tools: ['spring', 'java'] },
        { name: 'Security', does: 'Spring Security checks who is asking, with a signed token (JWT), and what they may do.', tools: ['spring'] },
        { name: 'Business rules', does: 'The rules of staff management, kept apart from the requests and the data.', tools: ['java'] },
        { name: 'Data access', does: 'Hibernate turns Java objects into database rows, and back.', tools: ['java'] },
        { name: 'Database', does: 'A schema I designed for storing and finding staff records.', tools: ['postgres'] },
      ],
    },
  },
  {
    slug: 'calpay',
    name: 'Calpay',
    meta: 'Side project · Flutter, Riverpod, encrypted SQLite, Gemini · Android · In use on my own phone',
    title: 'Know where your money went.',
    text: 'I kept giving up on tracking my expenses because it took too long. So I built an app where adding one takes a few seconds, even while it’s locked. The data is stored encrypted on the phone. AI can read a receipt or a quick list, but nothing is saved until I approve it.',
    media: 'work/calpay',
    device: 'phone',
    shows: 'Calpay, with made-up amounts: an expense added while locked, then cashflow, accounts, budgets, and a quick list that AI turns into entries to check',
    links: [{ label: 'Source code', href: 'https://github.com/papabaab/calpay' }],
    details: {
      role: 'My own project, from the first question to the app on my phone. I built it with AI coding agents, and the decisions were mine.',
      layers: [
        { name: 'Screens', does: 'Each feature has its own screens. Riverpod keeps them up to date when an amount changes.', tools: ['flutter', 'dart'] },
        { name: 'Money rules', does: 'Amounts are whole numbers and balances are always calculated. The screens never touch the database directly.', tools: ['dart'] },
        { name: 'AI gateway', does: 'The only way out to the AI. It sends what a request needs and returns drafts.', tools: ['gemini', 'firebase'] },
        { name: 'Encrypted database', does: 'Every entry and receipt photo, readable only with a key kept by the phone.', tools: ['sqlite'] },
      ],
      also: ['android', 'git'],
    },
  },
];

export interface SmallProject {
  name: string;
  text: string;
  stack: string;
  /** Picture in /assets. With `clip`, a video plays over it. */
  picture: string;
  clip?: string;
  /** The clip was filmed on a phone, so it is shown in one. */
  phone?: boolean;
  shows: string;
  links?: Link[];
  details: Details;
}

export const moreWork: SmallProject[] = [
  {
    name: 'iveez Landing Page',
    text: 'a 3D website that presents the iveez app and leads to the stores.',
    stack: 'React, Three.js, GSAP',
    picture: 'work/iveez.webp',
    clip: 'work/iveez-site.mp4',
    shows: 'The iveez landing page, in 3D',
    links: [{ label: 'Website', href: 'https://iveezapp.web.app/' }],
    details: {
      role: 'I designed and built the page. The mobile app is a separate project.',
      layers: [
        { name: 'Page', does: 'The text, the buttons and the links to the stores.', tools: ['react', 'typescript', 'tailwind'] },
        { name: 'Animation', does: 'Ties every movement to the scroll.', tools: ['gsap'] },
        { name: '3D scene', does: 'Phones, dishes and shopping bags drawn live in the browser.', tools: ['three'] },
        { name: 'Hosting', does: 'Puts the page online.', tools: ['firebase'] },
      ],
      also: ['vite'],
    },
  },
  {
    name: 'Taxibokko',
    text: 'a car-sharing app I co-founded and led development on.',
    stack: 'Ionic, Angular, Node.js, Firebase',
    picture: 'scene/taxibokko.jpg',
    clip: 'scene/taxibokko.mp4',
    phone: true,
    shows: 'The Taxibokko app',
    details: {
      role: 'Co-founder and lead developer, front end and back end.',
      layers: [
        { name: 'Mobile app', does: 'Riders look for a shared car on a live map.', tools: ['ionic', 'angular', 'typescript'] },
        { name: 'Maps', does: 'Places and positions from Google’s services.', tools: ['maps'] },
        { name: 'Server', does: 'The logic behind the app.', tools: ['node'] },
        { name: 'Cloud', does: 'Where the app’s data is kept.', tools: ['firebase'] },
      ],
      also: ['figma'],
    },
  },
  {
    name: 'RV-ACD Website',
    text: 'volunteer work on a Senegalese political party’s website.',
    stack: 'Angular, Firebase',
    picture: 'work/rv-acd.webp',
    shows: 'The RV-ACD logo',
    links: [{ label: 'Website', href: 'https://rv-acd.com' }],
    details: {
      role: 'Volunteer work on the public website. The mobile app is a separate project.',
      layers: [
        { name: 'Website', does: 'Pages, articles and forms, on computers and phones.', tools: ['angular', 'typescript', 'bootstrap', 'material'] },
        { name: 'Articles and data', does: 'Content is stored in the cloud, so pages always show the latest version.', tools: ['firebase'] },
      ],
    },
  },
  {
    name: 'Hadara Map',
    text: 'volunteer front-end work on a website for the CMT (Colloque Mondial de la Tidjaniya).',
    stack: 'Angular',
    picture: 'work/hadara.webp',
    shows: 'Home page of Hadara Map',
    links: [{ label: 'Website', href: 'https://www.hadaramap.com/' }],
    details: {
      role: 'Volunteer. I did some of the Angular front-end work; others on the project built the rest.',
      layers: [
        { name: 'Website', does: 'Find a gathering place, see prayer times and events, in several languages.', tools: ['angular', 'typescript', 'primeng'] },
        { name: 'Map', does: 'Shows gathering places near you or near an address.', tools: ['maps'] },
        { name: 'Project services', does: 'The project’s own server sends the places and events. This part isn’t mine.', tools: [] },
      ],
    },
  },
  {
    name: 'Microfinance Digitale',
    text: 'a digital finance platform with an AI assistant for analysis.',
    stack: 'Angular, NestJS, Gemini, Docker',
    picture: 'work/microfinance.webp',
    shows: 'Home page of Microfinance Digitale',
    links: [{ label: 'Website', href: 'https://microfinance-digitale-codecrafter-oytr2c9lg.vercel.app/home' }],
    details: {
      role: 'Team project from the Talent 4 Startups bootcamp, 2024. It helps a microfinance institution handle loan requests faster.',
      layers: [
        { name: 'Website', does: 'Separate areas for clients, agents and administrators, with charts.', tools: ['angular', 'tailwind', 'chartjs'] },
        { name: 'API', does: 'Accounts and loan requests, available over REST and GraphQL.', tools: ['nest', 'graphql'] },
        { name: 'AI assistant', does: 'A separate microservice. It reads a loan request and suggests a credit score from 0 to 100%.', tools: ['nest', 'gemini'] },
        { name: 'Database', does: 'Users, loans and conversations.', tools: ['mongo'] },
      ],
      also: ['docker', 'actions'],
    },
  },
  {
    name: 'School Management App',
    text: 'my first app: an Android app for the staff, instructors and students of EDACY, in 2019.',
    stack: 'Java, Android, Firebase',
    picture: 'work/edacy.webp',
    clip: 'work/edacy.mp4',
    phone: true,
    shows: 'The EDACY app: course list, a lesson’s details and the list of cohorts',
    details: {
      role: 'I built it in 2019 for EDACY’s work-learning programme, while learning Android there.',
      layers: [
        { name: 'Screens', does: 'Students find their courses, homework and resources. Staff see every cohort.', tools: ['android', 'java'] },
        { name: 'App logic', does: 'Kept apart from the screens. It decides what staff, instructors and students can see.', tools: ['java'] },
        { name: 'Cloud', does: 'Handles accounts and sign-in.', tools: ['firebase'] },
      ],
    },
  },
];
