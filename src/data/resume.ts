// Single source of truth for all portfolio content.
// Everything here comes from Richa_Kumari_Resume_Final.pdf and her public profiles.
// Edit this file to update the portfolio — no other file needs to change.

export const profile = {
  name: 'Richa Kumari',
  shortTitle: 'Software Developer | Mobile App Developer',
  titleLine: 'Software Developer | Flutter Developer | Kotlin Android Developer',
  location: 'Jaipur, Rajasthan, India',
  email: 'jharicha874@gmail.com',
  // Phone number intentionally left out (private). Add it here only if you want it public.
  links: {
    linkedin: 'https://www.linkedin.com/in/richa-jha-b5b114301/',
    github: 'https://github.com/Richajha23',
    leetcode: 'https://leetcode.com/u/Richajha_23/',
  },
  resumePdf: '/resume/Richa_Kumari_Resume.pdf',
  // Photos of Richa. Left empty on purpose until she supplies the one she wants.
  // Put a transparent PNG in /public/avatar/ and set the path here, e.g. '/avatar/richa.png'.
  photoCutout: '/avatar/richa-suit.png',
  // Head-and-shoulders photo used in Professional Mode and the mirror (the big full-length one is only for the intro).
  proPhoto: '/avatar/richa-photo.jpg',
  // Image for the cinematic intro (full-length, blazer / shirt / formal trousers). Empty = silhouette.
  introPortrait: '/avatar/richa-suit.png',
}

export const about = {
  paragraphs: [
    'Final-year Computer Science (B.Tech) student and Flutter mobile app developer with hands-on experience building cross-platform applications using Flutter, FastAPI and Firebase.',
    'Skilled in FastAPI-based backend integration, secure authentication (JWT, Firebase Auth) and multi-vendor backend architecture, with a solid foundation in Data Structures, OOP, DBMS and Operating Systems.',
    'Currently working on a Kotlin Android application at Tech Pro Solutions.',
    'Seeking a full-time Software Engineer / Mobile App Developer role.',
  ],
}

export type SkillGroup = { id: string; title: string; items: string[] }
export const skills: SkillGroup[] = [
  { id: 'lang', title: 'Programming Languages', items: ['Python', 'Dart', 'Java', 'C', 'SQL', 'Kotlin'] },
  { id: 'mobile', title: 'Mobile Development', items: ['Flutter', 'Cross-Platform App Development', 'iOS Development', 'Android Development', 'Material Design'] },
  { id: 'backend', title: 'Backend Development', items: ['FastAPI', 'SQLAlchemy', 'Alembic', 'Pydantic', 'JWT Authentication', 'Uvicorn', 'Authentication & Authorization', 'Multi-Vendor Backend Architecture'] },
  { id: 'db', title: 'Databases', items: ['PostgreSQL', 'Firebase Firestore', 'MySQL', 'DBeaver'] },
  { id: 'cloud', title: 'Cloud & Firebase', items: ['Firebase Authentication', 'Cloud Firestore', 'Firebase Storage'] },
  { id: 'tools', title: 'Developer Tools', items: ['Git', 'GitHub', 'VS Code', 'Android Studio', 'Xcode', 'Postman', 'Swagger'] },
  { id: 'deploy', title: 'Deployment', items: ['Google Play Store', 'Apple App Store'] },
  { id: 'ai', title: 'AI & LLM Automations', items: ['AI Automations', 'LLM Automations'] },
  { id: 'cs', title: 'CS Fundamentals', items: ['Data Structures & Algorithms (DSA)', 'Object-Oriented Programming (OOP)', 'DBMS', 'Operating Systems (OS)'] },
]

export type Experience = { id: string; role: string; company: string; mode: string; dates: string; points: string[] }
export const experience: Experience[] = [
  {
    id: 'techpro',
    role: 'Software Development Intern',
    company: 'Tech Pro Solutions',
    mode: 'Jaipur (Onsite)',
    dates: 'Dec 2026 – Present',
    points: [
      'Reviewing the existing SEO Agent website as part of a native Android app conversion in Kotlin.',
      'Mapping website features, screens and user flows to plan the Android app structure.',
      'Documented the project scope and researched potential AI automation workflows for the SEO portal.',
    ],
  },
  {
    id: 'influence',
    role: 'Flutter (App Developer) Intern',
    company: 'Influence Nexus — A Venture of WIZ4U Group',
    mode: 'Onsite',
    dates: 'Started Jul 2026 · Completed',
    points: [
      'Developed responsive Flutter interfaces for a creator-economy product across Android and iOS.',
      'Integrated FastAPI-based backend services, Firebase and authentication in collaboration with web and backend teams.',
    ],
  },
  {
    id: 'corizo',
    role: 'Software Developer Intern & Trainee',
    company: 'Corizo',
    mode: 'Remote',
    dates: 'Completed',
    points: ['Completed a structured internship and training program covering software development fundamentals, hands-on coding practices and project-based learning.'],
  },
  {
    id: 'salesforce',
    role: 'Programming Architect Intern & Trainee',
    company: 'Salesforce Training Program',
    mode: 'Remote',
    dates: 'Completed',
    points: ['Completed training in Salesforce platform development, Apex programming and cloud-based application architecture.'],
  },
]

export type Project = { id: string; name: string; tagline: string; stack: string[]; points: string[]; github?: string; demo?: string }
export const projects: Project[] = [
  {
    id: 'rayzokart',
    name: 'RAYZOKART',
    tagline: 'Multi-Vendor Automotive Spare Parts Marketplace',
    stack: ['Flutter', 'FastAPI', 'PostgreSQL', 'Firebase', 'JWT'],
    points: [
      'Developed a multi-vendor automotive spare-parts marketplace with dedicated Buyer, Wholesale Buyer, Seller, Admin and Courier modules.',
      'Implemented secure authentication, order management, inventory tracking, GST-compliant invoicing and weight-based shipping calculations.',
    ],
    // github: 'https://github.com/Richajha23/<repo>',  // add when public
  },
  {
    id: 'voting',
    name: 'Online Voting System',
    tagline: 'Secure mobile voting application',
    stack: ['Flutter', 'Firebase Authentication', 'Cloud Firestore'],
    points: [
      'Built a secure mobile voting application enabling authenticated users to cast votes with real-time vote tracking.',
      'Integrated Firebase Authentication and Cloud Firestore to maintain data integrity and prevent duplicate voting.',
    ],
  },
  {
    id: 'calculator',
    name: 'Simple Calculator',
    tagline: 'Responsive calculator app',
    stack: ['Flutter', 'Dart'],
    points: ['Developed a responsive calculator app supporting standard arithmetic operations with a clean, reusable widget-based UI.'],
  },
]

export type Achievement = { id: string; title: string; detail: string }
export const achievements: Achievement[] = [
  { id: 'sih', title: 'Smart India Hackathon', detail: 'Participated in Smart India Hackathon (SIH) — 2023, 2024 and 2025.' },
  { id: 'hackathons', title: 'Hackathon Circuit', detail: 'Competed in hackathons hosted by UEM, Manipal, Shankara Global and Amity University.' },
  { id: 'scintillations', title: '3rd Position — Scintillations Tech Fest', detail: 'Secured 3rd position as Project Leader at Scintillations Tech Fest.' },
  { id: 'fresher', title: 'Miss Fresher 2023', detail: 'Awarded Miss Fresher 2023 at Arya College of Engineering & IT.' },
  { id: 'dance', title: 'Cultural & Dance', detail: 'Active participant in inter-college dance competitions and cultural events.' },
]

export type EducationItem = { id: string; title: string; school: string; dates: string; note?: string }
export const education: EducationItem[] = [
  { id: 'btech', title: 'B.Tech — Computer Science & Engineering', school: 'Arya College of Engineering & IT, Jaipur', dates: '2023 – 2027 (Expected)', note: 'Current CGPA: 9.8' },
  { id: 'xii', title: 'Class XII', school: 'C.K. J College', dates: '2022 – 2023' },
  { id: 'x', title: 'Class X', school: 'Don Bosco Convent School', dates: '2020 – 2021' },
]

export type RoomInfo = { id: number; code: string; name: string; section: string; theme: string }
export const rooms: RoomInfo[] = [
  { id: 1, code: '01', name: 'The Forgotten Identity', section: 'About Me', theme: '#c98a3c' },
  { id: 2, code: '02', name: 'The Forbidden Laboratory', section: 'Technical Skills', theme: '#3fd6c4' },
  { id: 3, code: '03', name: 'The Chamber of Memories', section: 'Experience', theme: '#e0c48a' },
  { id: 4, code: '04', name: 'The Secret Basement', section: 'Projects', theme: '#dc143c' },
  { id: 5, code: '05', name: 'The Hall of Glory', section: 'Achievements', theme: '#e8b84a' },
  { id: 6, code: '06', name: 'The Haunted Library', section: 'Education', theme: '#d99a4e' },
  { id: 7, code: '07', name: 'The Cursed Archive', section: 'Resume', theme: '#b0122a' },
  { id: 8, code: '08', name: 'The Final Escape', section: 'Contact & Hire Me', theme: '#9bafc9' },
]
