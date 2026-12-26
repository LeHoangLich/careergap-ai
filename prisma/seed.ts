import { PrismaClient } from "@prisma/client";
import { hashPassword } from "@/lib/auth";
import { DEFAULT_SKILL_RUBRICS } from "@/lib/rubric";
import { formatCitySlug, formatSeoQuery } from "@/lib/seo-query";

const prisma = new PrismaClient();

interface CompanySeed {
  slug: string;
  name: string;
  logoText: string;
  logoColor: string;
  city: string;
  country: string;
  industry: string;
  companySize: string;
  workingDays: string;
  overtimePolicy: string;
  description: string;
  skills: string[];
  isTopEmployer: boolean;
  rating: number;
}

interface JobSeed {
  slug: string;
  title: string;
  companySlug: string;
  city: string;
  workMode: "At Office" | "Hybrid" | "Remote";
  salaryMin: number;
  salaryMax: number;
  currency: string;
  level: "Intern" | "Fresher" | "Junior" | "Mid-Senior" | "Senior" | "Lead";
  skills: string[];
  summary: string;
  description: string;
  requirements: string[];
  benefits: string[];
  isHot: boolean;
}

interface SkillTagSeed {
  name: string;
  category: "Skill and Title" | "Expertise";
  popularity: number;
}

interface ArticleSeed {
  slug: string;
  title: string;
  titleVi: string;
  excerpt: string;
  excerptVi: string;
  content: string;
  contentVi: string;
  category: string;
  readTimeMinutes: number;
  featured: boolean;
  publishedAt: Date;
}

const COMPANIES: CompanySeed[] = [
  {
    slug: "mb-bank",
    name: "MB Bank",
    logoText: "MB",
    logoColor: "#1D4ED8",
    city: "Ha Noi",
    country: "Vietnam",
    industry: "Banking & Fintech",
    companySize: "1000+ employees",
    workingDays: "Monday - Friday",
    overtimePolicy: "No OT",
    description:
      "Digital banking pioneer serving over 28 million customers in Vietnam with high-throughput core banking microservices, cloud-native payment rails, and AI-driven risk scoring.",
    skills: ["Java", "Spring Boot", "Microservices", "SQL", "Cloud"],
    isTopEmployer: true,
    rating: 4.6,
  },
  {
    slug: "naver-vietnam",
    name: "NAVER Vietnam",
    logoText: "NV",
    logoColor: "#059669",
    city: "Ho Chi Minh",
    country: "Vietnam",
    industry: "AI & Consumer Tech",
    companySize: "301-500 employees",
    workingDays: "Monday - Friday",
    overtimePolicy: "No OT",
    description:
      "Global R&D center of Korea's leading internet company, building large-scale AI assistants, search intelligence, multimedia platforms, and modern web applications.",
    skills: ["AI", "Python", "Kubernetes", "React", "TypeScript"],
    isTopEmployer: true,
    rating: 4.8,
  },
  {
    slug: "motorola-solutions",
    name: "Motorola Solutions",
    logoText: "MS",
    logoColor: "#0F172A",
    city: "Ho Chi Minh",
    country: "Vietnam",
    industry: "Telecom & Security",
    companySize: "501-1000 employees",
    workingDays: "Monday - Friday",
    overtimePolicy: "No OT",
    description:
      "Mission-critical communications, public safety software, command center cloud platforms, and high-reliability embedded security systems.",
    skills: ["C#", ".NET", "C++", "Security", "Cloud"],
    isTopEmployer: true,
    rating: 4.7,
  },
  {
    slug: "grab-vietnam",
    name: "Grab Vietnam",
    logoText: "GR",
    logoColor: "#16A34A",
    city: "Ho Chi Minh",
    country: "Vietnam",
    industry: "SuperApp & Mobility",
    companySize: "1000+ employees",
    workingDays: "Monday - Friday",
    overtimePolicy: "No OT",
    description:
      "Southeast Asia's leading superapp engineering hub focused on real-time dispatch, high-frequency fintech ledgers, distributed Golang backends, and multi-region AWS reliability.",
    skills: ["Golang", "Kubernetes", "AWS", "Kafka", "PostgreSQL"],
    isTopEmployer: true,
    rating: 4.8,
  },
  {
    slug: "fpt-ai-cloud",
    name: "FPT AI & Cloud",
    logoText: "FP",
    logoColor: "#EA580C",
    city: "Da Nang",
    country: "Vietnam",
    industry: "Cloud & AI Infrastructure",
    companySize: "501-1000 employees",
    workingDays: "Monday - Friday",
    overtimePolicy: "Extra salary for OT",
    description:
      "Sovereign AI factory and enterprise cloud provider delivering GPU clusters, MLOps pipelines, enterprise SaaS, and generative AI solutions across APAC.",
    skills: ["Python", "PyTorch", "Docker", "AWS", "MLOps"],
    isTopEmployer: true,
    rating: 4.5,
  },
  {
    slug: "toshiba-software-vietnam",
    name: "Toshiba Software Development Vietnam",
    logoText: "TS",
    logoColor: "#DC2626",
    city: "Ha Noi",
    country: "Vietnam",
    industry: "Embedded & Enterprise",
    companySize: "501-1000 employees",
    workingDays: "Monday - Friday",
    overtimePolicy: "No OT",
    description:
      "Strategic R&D subsidiary specializing in automotive firmware, industrial IoT, semiconductor verification, and automated quality engineering.",
    skills: ["C++", "Java", "Linux", "Tester", "Embedded"],
    isTopEmployer: true,
    rating: 4.5,
  },
  {
    slug: "careergap-sandbox",
    name: "CareerGap Sandbox Studio",
    logoText: "CG",
    logoColor: "#4F46E5",
    city: "Ho Chi Minh",
    country: "Vietnam",
    industry: "AI & Career Tech",
    companySize: "50-100 employees",
    workingDays: "Monday - Friday",
    overtimePolicy: "No OT",
    description:
      "Dedicated sandbox employer for testing recruiter workflows and AI CV screening.",
    skills: ["TypeScript", "React", "Next.js", "PostgreSQL"],
    isTopEmployer: false,
    rating: 4.8,
  },
];

const JOBS: JobSeed[] = [
  {
    slug: "senior-ai-llm-engineer-naver",
    title: "Senior AI / LLM Engineer (RAG & Agents)",
    companySlug: "naver-vietnam",
    city: "Ho Chi Minh",
    workMode: "Hybrid",
    salaryMin: 2800,
    salaryMax: 4500,
    currency: "USD",
    level: "Senior",
    skills: ["AI", "Python", "TypeScript", "Docker", "Kubernetes"],
    summary:
      "Architect production RAG pipelines, tool-calling AI agents, and low-latency LLM serving infrastructure for millions of daily users.",
    description:
      "Join NAVER Vietnam's Applied AI Platform team to design, evaluate, and scale multilingual LLM applications, retrieval pipelines, and agentic workflows integrated into consumer products.",
    requirements: [
      "4+ years building backend or machine learning systems in Python and TypeScript",
      "Hands-on experience with LLM orchestration, RAG evaluation, embeddings, and prompt engineering",
      "Proficiency containerizing inference microservices with Docker and Kubernetes",
      "Solid understanding of latency budgets, observability, and structured output schemas",
    ],
    benefits: [
      "13th month salary plus performance bonus up to 3 months",
      "MacBook Pro M3 Max and dedicated GPU experimentation budget",
      "Premium health insurance for employee and 2 family members",
    ],
    isHot: true,
  },
  {
    slug: "fullstack-react-nextjs-engineer-naver",
    title: "Senior Full-Stack Engineer (React / Next.js / TypeScript)",
    companySlug: "naver-vietnam",
    city: "Ho Chi Minh",
    workMode: "Hybrid",
    salaryMin: 1800,
    salaryMax: 3000,
    currency: "USD",
    level: "Mid-Senior",
    skills: ["React", "Next.js", "TypeScript", "Node.js", "PostgreSQL"],
    summary:
      "Build high-performance Next.js App Router web products with Server Components, streaming UI, and type-safe APIs.",
    description:
      "Work closely with product managers and AI researchers to deliver interactive web experiences with sub-second page transitions, strict TypeScript contracts, and scalable PostgreSQL data models.",
    requirements: [
      "3+ years of production experience with React, Next.js, and modern TypeScript",
      "Strong grasp of SSR, Server Actions, caching strategies, and Core Web Vitals",
      "Experience designing relational schemas and REST/GraphQL backends with Node.js and PostgreSQL",
      "Habit of writing automated integration and unit tests",
    ],
    benefits: [
      "Hybrid work policy (3 days in District 1 office, 2 days remote)",
      "Annual learning stipend of $1,200 for courses and conferences",
      "20 days paid annual leave",
    ],
    isHot: true,
  },
  {
    slug: "product-ui-ux-design-engineer-naver",
    title: "Product UI/UX Design Engineer",
    companySlug: "naver-vietnam",
    city: "Remote",
    workMode: "Remote",
    salaryMin: 1600,
    salaryMax: 2700,
    currency: "USD",
    level: "Mid-Senior",
    skills: ["Design", "React", "TypeScript", "Next.js"],
    summary:
      "Bridge design systems and frontend architecture by crafting accessible tokens, Figma libraries, and polished React components.",
    description:
      "Own our multi-brand design system from Figma tokens to accessible React and Next.js primitives used across consumer and enterprise portals.",
    requirements: [
      "3+ years in Product Design, UI Engineering, or Design Systems",
      "Fluency in Figma component architecture, typography, WCAG contrast, and responsive layouts",
      "Ability to ship production React and TypeScript UI components",
      "Portfolio demonstrating end-to-end UX problem solving",
    ],
    benefits: [
      "100% Remote across Vietnam with home-office setup allowance",
      "Annual retreat in Seoul or Jeju",
      "Full private medical and dental coverage",
    ],
    isHot: false,
  },
  {
    slug: "principal-csharp-dotnet-architect-motorola",
    title: "Lead C# / .NET Cloud Architect",
    companySlug: "motorola-solutions",
    city: "Ho Chi Minh",
    workMode: "Hybrid",
    salaryMin: 3200,
    salaryMax: 4800,
    currency: "USD",
    level: "Lead",
    skills: ["C#", ".NET", "Cloud", "Security", "SQL"],
    summary:
      "Lead mission-critical command center backends built on modern .NET 8, C#, zero-trust security, and distributed cloud SQL.",
    description:
      "Guide architecture and engineering excellence for high-availability public safety cloud services handling real-time telemetry, encrypted dispatch, and multi-tenant compliance.",
    requirements: [
      "6+ years developing enterprise distributed systems with C# and .NET Core / .NET 8",
      "Deep expertise in cloud-native patterns, OAuth2/OIDC Security, and SQL query tuning",
      "Proven track record mentoring senior engineers and leading architecture reviews",
      "Strong English communication with global engineering counterparts in North America",
    ],
    benefits: [
      "Competitive USD-pegged compensation package and RSU grant",
      "18 days annual leave from year one",
      "Zero-OT engineering culture focused on sustainable delivery",
    ],
    isHot: true,
  },
  {
    slug: "embedded-cpp-systems-engineer-motorola",
    title: "Senior C++ Mission-Critical Systems Engineer",
    companySlug: "motorola-solutions",
    city: "Ho Chi Minh",
    workMode: "At Office",
    salaryMin: 2400,
    salaryMax: 3800,
    currency: "USD",
    level: "Senior",
    skills: ["C++", "Security", "Linux", "Docker"],
    summary:
      "Develop ultra-reliable C++17/20 voice, cryptography, and real-time networking daemons on embedded Linux.",
    description:
      "Build low-latency audio routing, secure key exchange, and resilient radio-over-IP protocols powering emergency response devices worldwide.",
    requirements: [
      "4+ years of modern C++ (C++17/20) multithreading, memory management, and network programming",
      "Solid background in Linux systems programming, TLS/cryptography Security, and gdb/perf profiling",
      "Experience with reproducible CI toolchains using CMake and Docker",
    ],
    benefits: [
      "Dedicated hardware lab access in Etown campus",
      "Sign-on bonus for senior systems specialists",
      "Comprehensive premium healthcare for family",
    ],
    isHot: false,
  },
  {
    slug: "cloud-security-devsecops-specialist-motorola",
    title: "Senior Cloud Security & DevSecOps Engineer",
    companySlug: "motorola-solutions",
    city: "Remote",
    workMode: "Remote",
    salaryMin: 2600,
    salaryMax: 4000,
    currency: "USD",
    level: "Senior",
    skills: ["Security", "Cloud", "AWS", "Kubernetes", "Docker"],
    summary:
      "Harden multi-account AWS infrastructure, Kubernetes clusters, supply-chain signing, and automated threat detection.",
    description:
      "Embed security automation across every stage of our CI/CD lifecycle, from container image attestation to runtime Kubernetes policy enforcement on AWS.",
    requirements: [
      "4+ years in Cloud Security, DevSecOps, or Platform Engineering on AWS",
      "Production mastery of Kubernetes hardening, IAM least privilege, Docker, and Terraform",
      "Experience with SIEM monitoring, vulnerability management, and compliance frameworks (SOC2 / ISO 27001)",
    ],
    benefits: [
      "Remote-first flexibility anywhere in Vietnam",
      "Sponsored AWS & Kubernetes security certifications",
      "Annual wellness and ergonomic stipends",
    ],
    isHot: true,
  },
  {
    slug: "senior-java-microservices-engineer-mbbank",
    title: "Senior Java Microservices Engineer (Core Banking)",
    companySlug: "mb-bank",
    city: "Ha Noi",
    workMode: "At Office",
    salaryMin: 2200,
    salaryMax: 3600,
    currency: "USD",
    level: "Senior",
    skills: ["Java", "Spring Boot", "SQL", "Microservices", "Cloud"],
    summary:
      "Scale 24/7 instant payment microservices processing tens of thousands of TPS with Java 21 and Spring Boot.",
    description:
      "Design fault-tolerant payment clearing, account ledger, and Napas 24/7 integration services powering one of Vietnam's highest-volume retail banking apps.",
    requirements: [
      "4+ years building high-concurrency backends with Java (17/21) and Spring Boot",
      "Strong mastery of transactional SQL databases, distributed locking, and event-driven Microservices",
      "Experience deploying workloads on hybrid Cloud infrastructure",
    ],
    benefits: [
      "16-18 months total annual income package based on KPI",
      "Preferential staff banking & mortgage rates",
      "MB Care health insurance package",
    ],
    isHot: true,
  },
  {
    slug: "data-sql-analytics-engineer-mbbank",
    title: "Data & AI Credit Scoring Analytics Engineer",
    companySlug: "mb-bank",
    city: "Ha Noi",
    workMode: "Hybrid",
    salaryMin: 1700,
    salaryMax: 2800,
    currency: "USD",
    level: "Mid-Senior",
    skills: ["SQL", "Python", "PostgreSQL", "Cloud", "AI"],
    summary:
      "Build real-time feature stores, advanced SQL pipelines, and AI credit risk models for digital lending.",
    description:
      "Partner with risk data scientists and platform teams to transform raw banking events into governed SQL datasets and real-time AI scoring features.",
    requirements: [
      "3+ years writing complex analytical SQL, window functions, and query optimizations on PostgreSQL or data warehouses",
      "Strong Python data engineering skills and familiarity with ML/AI feature pipelines",
      "Understanding of data governance, PII masking, and Cloud storage architectures",
    ],
    benefits: [
      "Hybrid schedule in Cau Giay tech hub",
      "Quarterly innovation awards and training sponsorship",
      "Full social insurance on 100% gross salary",
    ],
    isHot: false,
  },
  {
    slug: "qa-automation-tester-mbbank",
    title: "QA Automation Tester (API & Mobile Banking)",
    companySlug: "mb-bank",
    city: "Ha Noi",
    workMode: "At Office",
    salaryMin: 1000,
    salaryMax: 1700,
    currency: "USD",
    level: "Junior",
    skills: ["Tester", "Java", "SQL", "TypeScript"],
    summary:
      "Ensure zero-defect mobile banking releases through automated API regression suites, Playwright/Appium tests, and SQL verification.",
    description:
      "Develop and maintain automated end-to-end and contract test suites covering payment flows, eKYC onboarding, and core API gateways.",
    requirements: [
      "1.5+ years as an Automation or Manual/Automation Tester in fintech or web/mobile apps",
      "Hands-on scripting with Java or TypeScript (Playwright, RestAssured, or Appium)",
      "Solid SQL skills to validate transaction integrity and edge cases",
    ],
    benefits: [
      "Structured mentorship path to Senior SDET",
      "Annual health checkup and team building trips",
      "Performance bonuses twice per year",
    ],
    isHot: false,
  },
  {
    slug: "senior-golang-distributed-systems-grab",
    title: "Senior Backend Engineer (Golang / Distributed Systems)",
    companySlug: "grab-vietnam",
    city: "Ho Chi Minh",
    workMode: "Hybrid",
    salaryMin: 3000,
    salaryMax: 4800,
    currency: "USD",
    level: "Senior",
    skills: ["Golang", "AWS", "Kubernetes", "PostgreSQL", "Docker"],
    summary:
      "Design ultra-low-latency Golang dispatch and pricing microservices serving millions of concurrent rides and deliveries.",
    description:
      "Own tier-1 Golang microservices in Grab's Marketplace & Fulfillment tribe with strict p99 latency SLAs, horizontal scaling on AWS EKS, and resilient PostgreSQL storage.",
    requirements: [
      "4+ years of backend engineering experience with production proficiency in Golang",
      "Deep understanding of concurrency, gRPC, PostgreSQL indexing, and distributed caching",
      "Hands-on operational ownership on AWS, Docker, and Kubernetes",
    ],
    benefits: [
      "GrabFlex annual benefits wallet for travel, wellness, and family",
      "Equity (RSUs) and generous annual bonus",
      "Monthly Grab ride & food allowances",
    ],
    isHot: true,
  },
  {
    slug: "staff-cloud-platform-sre-grab",
    title: "Lead Cloud Platform & SRE Architect",
    companySlug: "grab-vietnam",
    city: "Remote",
    workMode: "Remote",
    salaryMin: 3500,
    salaryMax: 5200,
    currency: "USD",
    level: "Lead",
    skills: ["AWS", "Cloud", "Kubernetes", "Docker", "Golang"],
    summary:
      "Architect multi-region AWS reliability, Kubernetes self-healing operators in Golang, and observability at petabyte scale.",
    description:
      "Lead platform reliability engineering initiatives that empower hundreds of product engineers with paved-road Kubernetes deployments, automated failover, and FinOps efficiency.",
    requirements: [
      "6+ years in Site Reliability, Cloud Platform, or Infrastructure Engineering",
      "Expert-level AWS networking/compute, Kubernetes cluster internals, and Docker",
      "Ability to write custom controllers, CLIs, and automation tooling in Golang",
    ],
    benefits: [
      "Remote work across Vietnam with quarterly Ho Chi Minh City offsites",
      "Top-of-market compensation + RSU refreshers",
      "Comprehensive global medical insurance",
    ],
    isHot: true,
  },
  {
    slug: "mlops-ai-infrastructure-engineer-fpt",
    title: "AI Infrastructure & MLOps Engineer",
    companySlug: "fpt-ai-cloud",
    city: "Da Nang",
    workMode: "Hybrid",
    salaryMin: 1900,
    salaryMax: 3200,
    currency: "USD",
    level: "Mid-Senior",
    skills: ["AI", "Python", "AWS", "Docker", "Kubernetes"],
    summary:
      "Orchestrate distributed GPU training clusters, model serving registries, and Kubernetes MLOps pipelines in Da Nang.",
    description:
      "Build the core MLOps platform enabling enterprise customers to fine-tune, quantize, and deploy foundation AI models seamlessly across hybrid cloud GPU nodes.",
    requirements: [
      "3+ years in MLOps, DevOps, or Backend Python engineering",
      "Strong experience scheduling GPU workloads on Kubernetes, Docker, and AWS",
      "Familiarity with PyTorch/vLLM serving, model monitoring, and CI/CD automation",
    ],
    benefits: [
      "Relocation support to coastal Da Nang campus",
      "Free access to H100/A100 GPU sandbox for R&D",
      "FPT Care insurance and campus sports facilities",
    ],
    isHot: true,
  },
  {
    slug: "fullstack-dotnet-react-developer-fpt",
    title: "Full-Stack C# .NET & React Developer",
    companySlug: "fpt-ai-cloud",
    city: "Da Nang",
    workMode: "At Office",
    salaryMin: 1100,
    salaryMax: 1800,
    currency: "USD",
    level: "Junior",
    skills: ["C#", ".NET", "React", "TypeScript", "SQL"],
    summary:
      "Build cloud console portals and billing workflows using ASP.NET Core (C#) APIs and modern React + TypeScript frontends.",
    description:
      "Collaborate in an agile product squad in Da Nang delivering self-service cloud management dashboards, subscription billing APIs, and tenant analytics.",
    requirements: [
      "1.5+ years developing web applications with C# / .NET and SQL Server or PostgreSQL",
      "Working proficiency with React, TypeScript, and RESTful API integration",
      "Eagerness to learn cloud architecture and automated testing practices",
    ],
    benefits: [
      "Clear career roadmap with bi-annual salary reviews",
      "Sponsored Microsoft Azure / AWS certifications",
      "Vibrant coastal tech campus in FPT City Da Nang",
    ],
    isHot: false,
  },
  {
    slug: "automotive-cpp-qa-engineer-toshiba",
    title: "Embedded C++ & Automated Verification Engineer",
    companySlug: "toshiba-software-vietnam",
    city: "Ha Noi",
    workMode: "Hybrid",
    salaryMin: 1600,
    salaryMax: 2600,
    currency: "USD",
    level: "Mid-Senior",
    skills: ["C++", "Tester", "Java", "Python"],
    summary:
      "Develop C++ ADAS simulation modules and Python/Java hardware-in-the-loop automated test frameworks.",
    description:
      "Work with Japanese automotive architects to build next-generation driver assistance software and high-coverage automated verification suites.",
    requirements: [
      "3+ years working with C++ in embedded, automotive, or industrial software",
      "Strong software verification / Tester mindset using Python or Java test harnesses",
      "Familiarity with Linux environments, Git workflows, and static code analysis",
    ],
    benefits: [
      "Short-term onsite training opportunities in Tokyo / Kawasaki",
      "Japanese & English language allowance",
      "No-OT balance and generous family health package",
    ],
    isHot: false,
  },
  {
    slug: "sandbox-fullstack-engineer-careergap",
    title: "Full-Stack Engineer (Sandbox)",
    companySlug: "careergap-sandbox",
    city: "Ho Chi Minh",
    workMode: "Hybrid",
    salaryMin: 1800,
    salaryMax: 3000,
    currency: "USD",
    level: "Mid-Senior",
    skills: ["TypeScript", "React", "Next.js", "PostgreSQL", "Docker"],
    summary:
      "Build full-stack AI career tools with Next.js, TypeScript, PostgreSQL, and Docker in our sandbox engineering studio.",
    description:
      "Sandbox role for testing end-to-end recruiter job posting, candidate application, and AI CV screening workflows.",
    requirements: [
      "3+ years of experience with TypeScript, React, and Next.js",
      "Solid PostgreSQL schema design and query optimization skills",
      "Experience containerizing web applications with Docker",
    ],
    benefits: [
      "Hybrid work arrangement in Ho Chi Minh City",
      "Annual learning and conference budget",
      "Comprehensive health insurance",
    ],
    isHot: false,
  },
  {
    slug: "intern-backend-nodejs-fpt",
    title: "Backend Node.js Developer Intern",
    companySlug: "fpt-ai-cloud",
    city: "Ho Chi Minh",
    workMode: "Hybrid",
    salaryMin: 250,
    salaryMax: 450,
    currency: "USD",
    level: "Intern",
    skills: ["JavaScript", "TypeScript", "Node.js", "PostgreSQL", "Git"],
    summary:
      "3 to 6 month paid internship for IT students building internal REST APIs with Node.js and PostgreSQL under a Senior mentor.",
    description:
      "Join our web engineering squad in Ho Chi Minh City to help build internal admin APIs, write SQL queries, fix small bugs, and learn Git pull request workflows. Students who perform well are considered for full-time Fresher offers.",
    requirements: [
      "3rd or 4th-year student in Computer Science, Software Engineering, or IT",
      "Basic working knowledge of JavaScript or TypeScript and SQL",
      "Available at least 4 half-days per week (internship stamp supported)",
    ],
    benefits: [
      "Monthly internship allowance (250 - 450 USD) and free parking",
      "1-on-1 code review from a Senior Backend Engineer",
      "Official internship confirmation stamp and full-time conversion path",
    ],
    isHot: false,
  },
  {
    slug: "intern-ai-data-naver",
    title: "AI & Data Engineering Intern (Python / SQL)",
    companySlug: "naver-vietnam",
    city: "Ha Noi",
    workMode: "Hybrid",
    salaryMin: 300,
    salaryMax: 500,
    currency: "USD",
    level: "Intern",
    skills: ["Python", "SQL", "AI", "PostgreSQL", "Linux"],
    summary:
      "Paid internship in Ha Noi cleaning datasets, writing Python automation scripts, and testing LLM prompt pipelines.",
    description:
      "Work alongside our data and AI engineers on real text classification and evaluation datasets. You will write Python scripts to preprocess data, query PostgreSQL metrics, and document experiment results.",
    requirements: [
      "Final-year student in Data Science, AI, or Information Systems",
      "Comfortable writing Python scripts and basic SQL joins",
      "Curious about applied AI/LLM workflows and willing to read English docs",
    ],
    benefits: [
      "Monthly allowance plus lunch support at our Ha Noi office",
      "Access to GPU sandbox environment and weekly engineering talks",
      "Direct evaluation for Fresher AI/Data Engineer roles after 3 months",
    ],
    isHot: true,
  },
  {
    slug: "fresher-fullstack-react-node-grab",
    title: "Fresher Full-Stack Web Developer (React & Node.js)",
    companySlug: "grab-vietnam",
    city: "Ho Chi Minh",
    workMode: "Hybrid",
    salaryMin: 550,
    salaryMax: 850,
    currency: "USD",
    level: "Fresher",
    skills: ["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL", "Git"],
    summary:
      "Fresher role for fresh graduates building internal merchant web tools with React, TypeScript, and Node.js.",
    description:
      "You will implement responsive screens from Figma, connect frontend views to Node.js REST APIs, write unit tests for key flows, and join weekly sprint planning with product designers and QA engineers.",
    requirements: [
      "Fresh IT graduate or under 1 year of web development experience",
      "Completed at least one capstone or personal web project using React and SQL",
      "Solid grasp of JavaScript, TypeScript, REST APIs, and Git branching",
    ],
    benefits: [
      "13th-month salary and bi-annual performance review",
      "Structured 3-month Fresher onboarding with assigned mentor",
      "Hybrid 3 days/week in Ho Chi Minh City and health insurance",
    ],
    isHot: true,
  },
  {
    slug: "fresher-frontend-react-cantho-fpt",
    title: "Fresher Frontend Developer (React / TypeScript)",
    companySlug: "fpt-ai-cloud",
    city: "Can Tho",
    workMode: "At Office",
    salaryMin: 500,
    salaryMax: 800,
    currency: "USD",
    level: "Fresher",
    skills: ["React", "TypeScript", "JavaScript", "REST API", "Git"],
    summary:
      "Build responsive web dashboards for enterprise clients at our Can Tho engineering campus using React and TypeScript.",
    description:
      "Collaborate with Backend and QA teammates in Can Tho to turn UI designs into clean React components, handle form validation and table filters, and fix cross-browser display bugs.",
    requirements: [
      "Graduate in IT or Computer Science (0 - 1 year of experience)",
      "Hands-on practice with React, HTML/CSS, and TypeScript in school or side projects",
      "Clear communication and willingness to learn from code reviews",
    ],
    benefits: [
      "Full social insurance, 13th-month bonus, and annual company trip",
      "Work at FPT Can Tho campus (Monday - Friday, no OT)",
      "Sponsored English and frontend certification courses",
    ],
    isHot: false,
  },
];

const SKILL_TAGS: SkillTagSeed[] = [
  { name: "AI", category: "Skill and Title", popularity: 99 },
  { name: "Cloud", category: "Skill and Title", popularity: 96 },
  { name: "SQL", category: "Skill and Title", popularity: 95 },
  { name: "Security", category: "Expertise", popularity: 93 },
  { name: "Java", category: "Skill and Title", popularity: 94 },
  { name: "AWS", category: "Skill and Title", popularity: 92 },
  { name: "Design", category: "Expertise", popularity: 88 },
  { name: "Tester", category: "Skill and Title", popularity: 90 },
  { name: "C#", category: "Skill and Title", popularity: 89 },
  { name: "C++", category: "Skill and Title", popularity: 86 },
  { name: ".NET", category: "Skill and Title", popularity: 89 },
  { name: "React", category: "Skill and Title", popularity: 97 },
  { name: "Next.js", category: "Skill and Title", popularity: 91 },
  { name: "TypeScript", category: "Skill and Title", popularity: 96 },
  { name: "Python", category: "Skill and Title", popularity: 95 },
  { name: "Golang", category: "Skill and Title", popularity: 87 },
  { name: "Node.js", category: "Skill and Title", popularity: 90 },
  { name: "Docker", category: "Skill and Title", popularity: 88 },
  { name: "Kubernetes", category: "Expertise", popularity: 89 },
  { name: "PostgreSQL", category: "Skill and Title", popularity: 85 },
  { name: "Spring Boot", category: "Skill and Title", popularity: 84 },
  { name: "Microservices", category: "Expertise", popularity: 86 },
  { name: "MLOps", category: "Expertise", popularity: 83 },
  { name: "DevSecOps", category: "Expertise", popularity: 82 },
];

const ARTICLES: ArticleSeed[] = [
  {
    slug: "bridging-ai-career-gap-vietnam-engineers-2026",
    title: "How Vietnamese Software Engineers Can Bridge the AI Career Gap in 90 Days",
    titleVi: "Lộ Trình 90 Ngày Giúp Kỹ Sư Phần Mềm Việt Nam Thu Hẹp Khoảng Cách Kỹ Năng AI",
    excerpt:
      "A practical roadmap from CRUD web development to production LLM orchestration, RAG evaluation, and AI-augmented engineering workflows.",
    excerptVi:
      "Hướng dẫn thực chiến chuyển dịch từ phát triển web truyền thống sang xây dựng hệ thống LLM, đánh giá RAG và quy trình kỹ thuật tích hợp AI.",
    content:
      "Most mid-level web engineers in Vietnam already possess the hardest prerequisite for AI engineering: building reliable APIs, data pipelines, and observable production services.\n\nPhase 1 (Weeks 1-4): Master structured LLM outputs with Zod schemas, deterministic scoring, streaming responses, and fallback providers so AI features never fail silently.\n\nPhase 2 (Weeks 5-8): Implement Retrieval-Augmented Generation (RAG) with pgvector or managed vector stores, chunking strategies, and automated evaluation suites that catch hallucinations before deployment.\n\nPhase 3 (Weeks 9-12): Ship an end-to-end production AI feature with latency tracking, token budgets, and rate limiting. Quantify your impact on your CV to unlock Senior AI-ready roles.",
    contentVi:
      "Phần lớn lập trình viên web tại Việt Nam đã có sẵn nền tảng quan trọng nhất cho kỹ thuật AI: thiết kế API ổn định, xử lý dữ liệu và giám sát hệ thống production.\n\nGiai đoạn 1 (Tuần 1-4): Làm chủ đầu ra có cấu trúc (Structured Output) với Zod, cơ chế streaming và fallback nhiều provider để tính năng AI luôn vận hành ổn định.\n\nGiai đoạn 2 (Tuần 5-8): Triển khai RAG với cơ sở dữ liệu vector, tối ưu chiến lược chia nhỏ tài liệu và xây dựng bộ kiểm thử đánh giá độ chính xác.\n\nGiai đoạn 3 (Tuần 9-12): Đưa một sản phẩm AI hoàn chỉnh lên môi trường thật có đo lường độ trễ, giới hạn chi phí token và rate limit, sau đó lượng hóa kết quả vào CV.",
    category: "AI Career Gap",
    readTimeMinutes: 7,
    featured: true,
    publishedAt: new Date("2026-02-15T08:00:00.000Z"),
  },
  {
    slug: "vietnam-it-salary-hiring-trends-2026",
    title: "Vietnam IT Salary & Skill Demand Report 2026: Cloud, AI, and High-Scale Backend",
    titleVi: "Báo Cáo Lương & Nhu Cầu Nhân Lực IT Việt Nam 2026: Cloud, AI & Backend Hiệu Năng Cao",
    excerpt:
      "Benchmark USD compensation ranges across Ho Chi Minh City, Ha Noi, Da Nang, and Remote roles—and see which skill combinations unlock senior offers.",
    excerptVi:
      "Phân tích mức lương USD tại TP.HCM, Hà Nội, Đà Nẵng và làm việc từ xa, cùng tổ hợp kỹ năng giúp ứng viên bứt phá lên vị trí Senior.",
    content:
      "Compensation in Vietnam's 2026 IT market increasingly rewards engineers who pair core language mastery (TypeScript, Java, Go, C#) with cloud infrastructure and AI integration.\n\nAcross Ho Chi Minh City and Ha Noi R&D hubs, Mid-Senior engineers averaging $1,800-$3,000 USD often bridge the gap to $3,200+ Senior bands by demonstrating distributed systems ownership, PostgreSQL query tuning, and CI/CD automation.\n\nRemote and hybrid global product teams also place a premium on clear technical writing, automated testing culture, and pragmatic architectural trade-offs.",
    contentVi:
      "Thị trường IT Việt Nam năm 2026 trả mức đãi ngộ vượt trội cho các kỹ sư kết hợp vững chuyên môn ngôn ngữ (TypeScript, Java, Go, C#) với hạ tầng Cloud và tích hợp AI.\n\nTại các trung tâm R&D ở TP.HCM và Hà Nội, nhóm Mid-Senior ($1,800-$3,000) thường bứt phá lên ngưỡng Senior ($3,200+) nhờ chứng minh được năng lực làm chủ hệ thống phân tán, tối ưu PostgreSQL và tự động hóa CI/CD.\n\nCác đội ngũ sản phẩm toàn cầu làm việc Hybrid/Remote cũng đánh giá rất cao tư duy viết tài liệu kỹ thuật rõ ràng và văn hóa kiểm thử tự động.",
    category: "Salary Report",
    readTimeMinutes: 9,
    featured: true,
    publishedAt: new Date("2026-02-10T08:00:00.000Z"),
  },
  {
    slug: "system-design-interview-playbook-mid-to-senior",
    title: "System Design Playbook: Moving from Mid-Level Developer to Senior Architect",
    titleVi: "Cẩm Nang System Design: Bước Chuyển Từ Lập Trình Viên Mid-Level Lên Senior Architect",
    excerpt:
      "Master back-of-the-envelope capacity planning, PostgreSQL partitioning, idempotent queues, and graceful degradation in technical interviews.",
    excerptVi:
      "Làm chủ bài toán ước lượng tải, phân mảnh PostgreSQL, hàng đợi bất biến và thiết kế chịu lỗi trong các vòng phỏng vấn kiến trúc hệ thống.",
    content:
      "System design interviews evaluate how you reason under constraints, not how many buzzwords you can list. Start every design by clarifying QPS, read/write ratios, and data retention.\n\nFocus on three pillars: (1) Storage & indexing decisions (why B-tree vs composite indexes, when to cache with Redis); (2) Asynchronous reliability (idempotency keys, dead-letter queues, retry backoff); and (3) Observability (SLIs, p95 latency budgets, and circuit breakers).",
    contentVi:
      "Phỏng vấn System Design đánh giá cách bạn ra quyết định trước các ràng buộc thực tế thay vì liệt kê công nghệ. Hãy luôn bắt đầu bằng việc làm rõ QPS, tỷ lệ đọc/ghi và mức độ nhất quán dữ liệu.\n\nTập trung vào 3 trụ cột: (1) Thiết kế lưu trữ & index PostgreSQL hợp lý; (2) Độ tin cậy bất đồng bộ với idempotency key và hàng đợi; (3) Khả năng quan sát hệ thống qua p95 latency và circuit breaker.",
    category: "System Design",
    readTimeMinutes: 6,
    featured: false,
    publishedAt: new Date("2026-01-28T08:00:00.000Z"),
  },
  {
    slug: "cloud-sre-kubernetes-production-checklist",
    title: "Cloud & SRE Essentials: What Top Employers Expect Beyond Basic Docker",
    titleVi: "Chuẩn Kỹ Năng Cloud & SRE: Các Công Ty Hàng Đầu Kỳ Vọng Gì Ngoài Docker Cơ Bản?",
    excerpt:
      "Why Kubernetes scheduling, OpenTelemetry tracing, IAM least-privilege security, and FinOps awareness separate senior engineers from the crowd.",
    excerptVi:
      "Vì sao quản trị Kubernetes, OpenTelemetry, bảo mật phân quyền tối thiểu và tối ưu chi phí Cloud là thước đo phân loại kỹ sư cấp cao.",
    content:
      "Running a Dockerfile locally is table stakes. Production readiness means knowing how Kubernetes handles liveness/readiness probes, horizontal pod autoscaling, and zero-downtime rolling updates.\n\nTop engineering teams also expect least-privilege IAM roles, centralized structured logging, distributed tracing, and proactive cloud cost monitoring.",
    contentVi:
      "Chạy được Docker ở máy cá nhân mới chỉ là điểm khởi đầu. Chuẩn production đòi hỏi bạn hiểu rõ liveness/readiness probes, autoscaling trên Kubernetes và triển khai không gián đoạn.\n\nCác doanh nghiệp lớn còn yêu cầu phân quyền IAM tối thiểu, log tập trung, distributed tracing và kiểm soát chi phí hạ tầng Cloud hiệu quả.",
    category: "Cloud & SRE",
    readTimeMinutes: 5,
    featured: false,
    publishedAt: new Date("2026-01-20T08:00:00.000Z"),
  },
  {
    slug: "csharp-dotnet-modernization-enterprise-fintech",
    title: "Modern C# & .NET 8 in Enterprise Fintech and Telecom: Skills That Command Top Pay",
    titleVi: "C# & .NET 8 Hiện Đại Trong Fintech Và Viễn Thông: Những Kỹ Năng Được Trả Lương Cao",
    excerpt:
      "Explore how global R&D centers in Vietnam combine .NET 8, native AOT, cloud security, and high-throughput SQL for mission-critical systems.",
    excerptVi:
      "Khám phá cách các trung tâm R&D toàn cầu tại Việt Nam kết hợp .NET 8, bảo mật đám mây và tối ưu SQL cho các hệ thống trọng yếu.",
    content:
      "Enterprise fintech and telecom R&D centers in Vietnam rely heavily on modern .NET 8 for low-latency transaction processing and strict type safety.\n\nKey differentiators include mastering async/await concurrency, Entity Framework Core query optimization vs Dapper, gRPC service-to-service communication, and containerizing .NET services on Linux.",
    contentVi:
      "Các trung tâm R&D tài chính và viễn thông tại Việt Nam tin dùng .NET 8 nhờ hiệu năng cao và độ an toàn kiểu dữ liệu chặt chẽ.\n\nĐiểm cộng lớn khi ứng tuyển là khả năng tối ưu bất đồng bộ async/await, tuning truy vấn SQL/EF Core, giao tiếp gRPC và đóng gói container .NET trên Linux.",
    category: "Backend Engineering",
    readTimeMinutes: 6,
    featured: false,
    publishedAt: new Date("2026-01-12T08:00:00.000Z"),
  },
  {
    slug: "cv-optimization-for-ai-skill-gap-analyzers",
    title: "Writing an Impact-Driven Engineering CV That Proves Real Production Depth",
    titleVi: "Cách Viết CV Kỹ Sư Phần Mềm Nêu Bật Tác Động Thực Tế Và Chiều Sâu Hệ Thống",
    excerpt:
      "Replace generic buzzwords with measurable latency wins, throughput metrics, and architectural ownership so hiring teams see your true level.",
    excerptVi:
      "Thay thế các từ khóa chung chung bằng số liệu tối ưu độ trễ, thông lượng và phạm vi làm chủ kiến trúc để chinh phục nhà tuyển dụng.",
    content:
      "Both human recruiters and AI skill-gap analyzers look for concrete evidence rather than bare keyword lists.\n\nInstead of writing 'Experienced in React and PostgreSQL', describe the outcome: 'Reduced p95 API latency by 42% by refactoring PostgreSQL composite indexes and introducing Redis caching for 120k daily active users.' Specific evidence raises your rubric score immediately.",
    contentVi:
      "Cả nhà tuyển dụng lẫn hệ thống phân tích CV AI đều tìm kiếm bằng chứng thực tế thay vì danh sách từ khóa rời rạc.\n\nThay vì viết 'Có kinh nghiệm React và PostgreSQL', hãy nêu rõ kết quả: 'Giảm 42% độ trễ p95 API nhờ tối ưu composite index PostgreSQL và bổ sung cache Redis cho 120k người dùng mỗi ngày.' Bằng chứng cụ thể sẽ nâng điểm đánh giá năng lực của bạn ngay lập tức.",
    category: "Career Growth",
    readTimeMinutes: 5,
    featured: false,
    publishedAt: new Date("2026-01-05T08:00:00.000Z"),
  },
];

async function main() {
  const demoSkills = ["TypeScript", "React", "JavaScript", "Git", "REST API"];

  await prisma.user.upsert({
    where: { email: "demo@careergapai.vn" },
    update: {
      name: "Nguyen Minh Khoa",
      role: "candidate",
      skills: JSON.stringify(demoSkills),
    },
    create: {
      email: "demo@careergapai.vn",
      name: "Nguyen Minh Khoa",
      role: "candidate",
      skills: JSON.stringify(demoSkills),
    },
  });

  const companyIdBySlug = new Map<string, string>();

  for (const company of COMPANIES) {
    const record = await prisma.company.upsert({
      where: { slug: company.slug },
      update: {
        name: company.name,
        logoText: company.logoText,
        logoColor: company.logoColor,
        city: company.city,
        country: company.country,
        industry: company.industry,
        companySize: company.companySize,
        workingDays: company.workingDays,
        overtimePolicy: company.overtimePolicy,
        description: company.description,
        skills: JSON.stringify(company.skills),
        isTopEmployer: company.isTopEmployer,
        rating: company.rating,
      },
      create: {
        slug: company.slug,
        name: company.name,
        logoText: company.logoText,
        logoColor: company.logoColor,
        city: company.city,
        country: company.country,
        industry: company.industry,
        companySize: company.companySize,
        workingDays: company.workingDays,
        overtimePolicy: company.overtimePolicy,
        description: company.description,
        skills: JSON.stringify(company.skills),
        isTopEmployer: company.isTopEmployer,
        rating: company.rating,
      },
    });
    companyIdBySlug.set(company.slug, record.id);
  }

  const sandboxCompanyId = companyIdBySlug.get("careergap-sandbox");
  if (!sandboxCompanyId) {
    throw new Error("Missing seeded sandbox company: careergap-sandbox");
  }

  const recruiterUser = await prisma.user.upsert({
    where: { email: "recruiter@careergapai.vn" },
    update: {
      name: "Tran Quoc Bao",
      role: "recruiter",
      accountStatus: "active",
      companyId: sandboxCompanyId,
      skills: JSON.stringify([]),
    },
    create: {
      email: "recruiter@careergapai.vn",
      name: "Tran Quoc Bao",
      role: "recruiter",
      accountStatus: "active",
      companyId: sandboxCompanyId,
      skills: JSON.stringify([]),
    },
  });

  await prisma.company.update({
    where: { id: sandboxCompanyId },
    data: { ownerId: recruiterUser.id },
  });

  const seedAdminPassword = process.env.SEED_ADMIN_PASSWORD?.trim() || "AdminPass123!";

  await prisma.user.upsert({
    where: { email: "admin@careergapai.vn" },
    update: {
      name: "System Admin",
      role: "admin",
      adminTier: "super_admin",
      accountStatus: "active",
      skills: JSON.stringify([]),
    },
    create: {
      email: "admin@careergapai.vn",
      name: "System Admin",
      role: "admin",
      adminTier: "super_admin",
      accountStatus: "active",
      passwordHash: hashPassword(seedAdminPassword),
      skills: JSON.stringify([]),
    },
  });

  await prisma.user.upsert({
    where: { email: "moderator@careergapai.vn" },
    update: {
      name: "Content Moderator",
      role: "admin",
      adminTier: "moderator",
      accountStatus: "active",
      skills: JSON.stringify([]),
    },
    create: {
      email: "moderator@careergapai.vn",
      name: "Content Moderator",
      role: "admin",
      adminTier: "moderator",
      accountStatus: "active",
      passwordHash: hashPassword(seedAdminPassword),
      skills: JSON.stringify([]),
    },
  });

  for (const job of JOBS) {
    const companyId = companyIdBySlug.get(job.companySlug);
    if (!companyId) {
      throw new Error(`Missing seeded company for slug: ${job.companySlug}`);
    }

    const citySlug = formatCitySlug(job.city);
    const skillSlugs = job.skills.map((skill) => formatSeoQuery(skill));

    await prisma.job.upsert({
      where: { slug: job.slug },
      update: {
        title: job.title,
        companyId,
        city: job.city,
        citySlug,
        workMode: job.workMode,
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        currency: job.currency,
        level: job.level,
        skills: JSON.stringify(job.skills),
        skillSlugs: JSON.stringify(skillSlugs),
        summary: job.summary,
        description: job.description,
        requirements: JSON.stringify(job.requirements),
        benefits: JSON.stringify(job.benefits),
        isHot: job.isHot,
      },
      create: {
        slug: job.slug,
        title: job.title,
        companyId,
        city: job.city,
        citySlug,
        workMode: job.workMode,
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        currency: job.currency,
        level: job.level,
        skills: JSON.stringify(job.skills),
        skillSlugs: JSON.stringify(skillSlugs),
        summary: job.summary,
        description: job.description,
        requirements: JSON.stringify(job.requirements),
        benefits: JSON.stringify(job.benefits),
        isHot: job.isHot,
      },
    });
  }

  for (const tag of SKILL_TAGS) {
    const slug = formatSeoQuery(tag.name);
    await prisma.skillTag.upsert({
      where: { name: tag.name },
      update: {
        slug,
        category: tag.category,
        popularity: tag.popularity,
      },
      create: {
        name: tag.name,
        slug,
        category: tag.category,
        popularity: tag.popularity,
      },
    });
  }

  for (const article of ARTICLES) {
    await prisma.article.upsert({
      where: { slug: article.slug },
      update: {
        title: article.title,
        titleVi: article.titleVi,
        excerpt: article.excerpt,
        excerptVi: article.excerptVi,
        content: article.content,
        contentVi: article.contentVi,
        category: article.category,
        readTimeMinutes: article.readTimeMinutes,
        featured: article.featured,
        publishedAt: article.publishedAt,
      },
      create: {
        slug: article.slug,
        title: article.title,
        titleVi: article.titleVi,
        excerpt: article.excerpt,
        excerptVi: article.excerptVi,
        content: article.content,
        contentVi: article.contentVi,
        category: article.category,
        readTimeMinutes: article.readTimeMinutes,
        featured: article.featured,
        publishedAt: article.publishedAt,
      },
    });
  }

  for (const rubric of DEFAULT_SKILL_RUBRICS) {
    await prisma.skillRubric.upsert({
      where: {
        roleFamily_level: {
          roleFamily: rubric.roleFamily,
          level: rubric.level,
        },
      },
      update: {
        summary: rubric.summary,
        criteriaJson: JSON.stringify(rubric.criteria),
      },
      create: {
        roleFamily: rubric.roleFamily,
        level: rubric.level,
        summary: rubric.summary,
        criteriaJson: JSON.stringify(rubric.criteria),
      },
    });
  }

  // Deduplicate recruiter_upload applications by (jobId, candidateEmail) keeping newest
  const uploadedApps = await prisma.jobApplication.findMany({
    where: {
      source: "recruiter_upload",
      candidateEmail: { not: "" },
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, jobId: true, candidateEmail: true },
  });
  const seenUploadKeys = new Set<string>();
  const duplicateUploadIds: string[] = [];
  for (const app of uploadedApps) {
    const key = `${app.jobId}::${app.candidateEmail.trim().toLowerCase()}`;
    if (seenUploadKeys.has(key)) {
      duplicateUploadIds.push(app.id);
    } else {
      seenUploadKeys.add(key);
    }
  }
  if (duplicateUploadIds.length > 0) {
    await prisma.jobApplication.deleteMany({
      where: { id: { in: duplicateUploadIds } },
    });
  }

  console.log(
    `Seeded CareerGap AI database: 1 demo user, ${COMPANIES.length} companies, ${JOBS.length} jobs, ${SKILL_TAGS.length} skill tags, ${ARTICLES.length} articles, ${DEFAULT_SKILL_RUBRICS.length} skill rubrics.`,
  );
}

main()
  .catch((error) => {
    console.error("Failed to seed database:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
