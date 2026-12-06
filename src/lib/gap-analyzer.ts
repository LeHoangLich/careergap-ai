import { z } from "zod";
import {
  generateStructuredObject,
  PROMPT_INJECTION_GUARD,
  redactPiiForLlm,
  wrapUntrustedContent,
} from "@/lib/llm-client";
import {
  computeDeterministicScore,
  type SkillAssessment,
  type SkillCategory,
} from "@/lib/scoring-engine";
import {
  formatRubricForPrompt,
  getRubricRequiredLevel,
  normalizeCareerLevel,
  type LoadedSkillRubric,
} from "@/lib/rubric";
import {
  formatParsedCvForPrompt,
  type ParsedCvProfile,
} from "@/lib/cv-parser";
import {
  formatRoadmapContextForPrompt,
  reconcileRoadmapToBudget,
  type RoadmapContext,
} from "@/lib/roadmap-context";

export interface RoadmapMilestone {
  phase: string; // e.g. "Phase 1 (Weeks 1-2)"
  title: string; // e.g. "Master Kubernetes & Container Orchestration"
  priority: "High" | "Medium" | "Optional";
  estimatedHours: number;
  skillsCovered: string[];
  actionItems: string[];
  resources: { title: string; url: string; type: "Docs" | "Course" | "Project" }[];
}

export interface GapAnalysisInput {
  cvText?: string;
  parsedCv?: ParsedCvProfile | null;
  currentSkills?: string[];
  targetRole: string;
  requiredSkills: string[];
  mustHaveSkills?: string[];
  niceToHaveSkills?: string[];
  minYearsExperience?: number | null;
  rubric?: LoadedSkillRubric | null;
  roadmapContext?: RoadmapContext | null;
  jobLevel?: string;
  jobDescription?: string;
  locale?: "en" | "vi";
}

export type GapAiProvider = "deepseek" | "gemini" | "openai" | "mock";

export function resolveActiveAiProvider(): GapAiProvider {
  if (process.env.DEEPSEEK_API_KEY?.trim()) return "deepseek";
  if (process.env.GEMINI_API_KEY?.trim()) return "gemini";
  if (process.env.OPENAI_API_KEY?.trim()) return "openai";
  return "mock";
}

export interface GapAnalysisResult {
  matchScore: number; // integer 0..100
  matchedSkills: string[];
  missingSkills: string[];
  weakSkills: string[];
  skillAssessments: SkillAssessment[];
  totalGapHours: number;
  extractedCvSkills: string[];
  summary: string;
  roadmap: RoadmapMilestone[];
  provider: GapAiProvider;
  fallbackReason?: "no_api_key" | "provider_error" | null;
}

export class GapValidationError extends Error {
  public readonly statusCode: number = 400;

  constructor(message: string) {
    super(message);
    this.name = "GapValidationError";
  }
}

interface SkillPatternEntry {
  canonical: string;
  pattern: RegExp;
}

const SKILL_DICTIONARY: SkillPatternEntry[] = [
  { canonical: "JavaScript", pattern: /(?<![A-Za-z0-9])javascript(?![A-Za-z0-9])/i },
  { canonical: "TypeScript", pattern: /(?<![A-Za-z0-9])typescript(?![A-Za-z0-9])/i },
  { canonical: "React", pattern: /(?<![A-Za-z0-9])react(?:\.?js)?(?![A-Za-z0-9])/i },
  { canonical: "Next.js", pattern: /(?<![A-Za-z0-9])next\.?js(?![A-Za-z0-9])/i },
  { canonical: "Vue", pattern: /(?<![A-Za-z0-9])vue(?:\.?js)?(?![A-Za-z0-9])/i },
  { canonical: "Angular", pattern: /(?<![A-Za-z0-9])angular(?:\.?js)?(?![A-Za-z0-9])/i },
  { canonical: "Node.js", pattern: /(?<![A-Za-z0-9])node\.?js(?![A-Za-z0-9])/i },
  { canonical: "Python", pattern: /(?<![A-Za-z0-9])python(?![A-Za-z0-9])/i },
  { canonical: "Java", pattern: /(?<![A-Za-z0-9])java(?![A-Za-z0-9])/i },
  { canonical: "Spring Boot", pattern: /(?<![A-Za-z0-9])spring\s+boot(?![A-Za-z0-9])/i },
  {
    canonical: "C#",
    pattern: /(?<![A-Za-z0-9])c#(?![A-Za-z0-9+#])|(?<![A-Za-z0-9])csharp(?![A-Za-z0-9])/i,
  },
  {
    canonical: ".NET",
    pattern: /(?<![A-Za-z0-9])(?:\.net|asp\.net|dotnet)(?![A-Za-z0-9])/i,
  },
  {
    canonical: "C++",
    pattern: /(?<![A-Za-z0-9])c\+\+(?:11|14|17|20|23)?(?![A-Za-z0-9+#])/i,
  },
  { canonical: "Golang", pattern: /(?<![A-Za-z0-9])golang(?![A-Za-z0-9])/i },
  { canonical: "Rust", pattern: /(?<![A-Za-z0-9])rust(?![A-Za-z0-9])/i },
  { canonical: "SQL", pattern: /(?<![A-Za-z0-9])sql(?![A-Za-z0-9])/i },
  { canonical: "PostgreSQL", pattern: /(?<![A-Za-z0-9])postgres(?:ql)?(?![A-Za-z0-9])/i },
  { canonical: "MySQL", pattern: /(?<![A-Za-z0-9])mysql(?![A-Za-z0-9])/i },
  { canonical: "MongoDB", pattern: /(?<![A-Za-z0-9])mongodb(?![A-Za-z0-9])/i },
  { canonical: "Redis", pattern: /(?<![A-Za-z0-9])redis(?![A-Za-z0-9])/i },
  { canonical: "Docker", pattern: /(?<![A-Za-z0-9])docker(?![A-Za-z0-9])/i },
  {
    canonical: "Kubernetes",
    pattern: /(?<![A-Za-z0-9])(?:kubernetes|k8s)(?![A-Za-z0-9])/i,
  },
  { canonical: "AWS", pattern: /(?<![A-Za-z0-9])aws(?![A-Za-z0-9])/i },
  { canonical: "Azure", pattern: /(?<![A-Za-z0-9])azure(?![A-Za-z0-9])/i },
  {
    canonical: "GCP",
    pattern: /(?<![A-Za-z0-9])(?:gcp|google\s+cloud)(?![A-Za-z0-9])/i,
  },
  { canonical: "Cloud", pattern: /(?<![A-Za-z0-9])cloud(?![A-Za-z0-9])/i },
  { canonical: "CI/CD", pattern: /(?<![A-Za-z0-9])ci\s*\/\s*cd(?![A-Za-z0-9])/i },
  { canonical: "Linux", pattern: /(?<![A-Za-z0-9])linux(?![A-Za-z0-9])/i },
  { canonical: "Git", pattern: /(?<![A-Za-z0-9])git(?![A-Za-z0-9])/i },
  {
    canonical: "REST API",
    pattern: /(?<![A-Za-z0-9])rest(?:ful)?\s+apis?(?![A-Za-z0-9])/i,
  },
  { canonical: "GraphQL", pattern: /(?<![A-Za-z0-9])graphql(?![A-Za-z0-9])/i },
  {
    canonical: "Microservices",
    pattern: /(?<![A-Za-z0-9])microservices?(?![A-Za-z0-9])/i,
  },
  { canonical: "Kafka", pattern: /(?<![A-Za-z0-9])kafka(?![A-Za-z0-9])/i },
  {
    canonical: "AI",
    pattern: /(?<![A-Za-z0-9])(?:ai|genai|llm)(?![A-Za-z0-9])/i,
  },
  {
    canonical: "Machine Learning",
    pattern: /(?<![A-Za-z0-9])machine\s+learning(?![A-Za-z0-9])/i,
  },
  { canonical: "PyTorch", pattern: /(?<![A-Za-z0-9])pytorch(?![A-Za-z0-9])/i },
  {
    canonical: "Security",
    pattern: /(?<![A-Za-z0-9])(?:security|cybersecurity|infosec)(?![A-Za-z0-9])/i,
  },
  {
    canonical: "Tester",
    pattern: /(?<![A-Za-z0-9])(?:tester|qa\s+automation|sdet)(?![A-Za-z0-9])/i,
  },
  {
    canonical: "Design",
    pattern:
      /(?<![A-Za-z0-9])(?:ui\s*\/\s*ux|ux\s+design|ui\s+design|product\s+design|visual\s+design|interaction\s+design|design\s+systems?|(?<!system\s)(?<!api\s)(?<!database\s)(?<!schema\s)(?<!software\s)(?<!architecture\s)(?<!technical\s)(?<!solution\s)(?<!data\s)(?<!service\s)(?<!network\s)(?<!backend\s)(?<!distributed\s)(?<!object-oriented\s)(?<!low-level\s)(?<!high-level\s)design)(?![A-Za-z0-9])/i,
  },
  { canonical: "Figma", pattern: /(?<![A-Za-z0-9])figma(?![A-Za-z0-9])/i },
  { canonical: "Tailwind CSS", pattern: /(?<![A-Za-z0-9])tailwind(?:\s*css)?(?![A-Za-z0-9])/i },
  { canonical: "MLOps", pattern: /(?<![A-Za-z0-9])mlops(?![A-Za-z0-9])/i },
  { canonical: "DevSecOps", pattern: /(?<![A-Za-z0-9])devsecops(?![A-Za-z0-9])/i },
  // Mobile
  { canonical: "Flutter", pattern: /(?<![A-Za-z0-9])flutter(?![A-Za-z0-9])/i },
  { canonical: "React Native", pattern: /(?<![A-Za-z0-9])react\s+native(?![A-Za-z0-9])/i },
  { canonical: "Swift", pattern: /(?<![A-Za-z0-9])swift(?![A-Za-z0-9])/i },
  { canonical: "Kotlin", pattern: /(?<![A-Za-z0-9])kotlin(?![A-Za-z0-9])/i },
  { canonical: "Dart", pattern: /(?<![A-Za-z0-9])dart(?![A-Za-z0-9])/i },
  { canonical: "Android", pattern: /(?<![A-Za-z0-9])android(?![A-Za-z0-9])/i },
  { canonical: "iOS", pattern: /(?<![A-Za-z0-9])ios(?![A-Za-z0-9])/i },
  // Additional Backend & Web
  { canonical: "PHP", pattern: /(?<![A-Za-z0-9])php(?![A-Za-z0-9])/i },
  { canonical: "Laravel", pattern: /(?<![A-Za-z0-9])laravel(?![A-Za-z0-9])/i },
  { canonical: "Ruby", pattern: /(?<![A-Za-z0-9])ruby(?![A-Za-z0-9])/i },
  { canonical: "Ruby on Rails", pattern: /(?<![A-Za-z0-9])ruby\s+on\s+rails(?![A-Za-z0-9])/i },
  { canonical: "NestJS", pattern: /(?<![A-Za-z0-9])nestjs(?![A-Za-z0-9])/i },
  { canonical: "Express", pattern: /(?<![A-Za-z0-9])express(?:\.?js)?(?![A-Za-z0-9])/i },
  { canonical: "Django", pattern: /(?<![A-Za-z0-9])django(?![A-Za-z0-9])/i },
  { canonical: "FastAPI", pattern: /(?<![A-Za-z0-9])fastapi(?![A-Za-z0-9])/i },
  { canonical: "Flask", pattern: /(?<![A-Za-z0-9])flask(?![A-Za-z0-9])/i },
  { canonical: "Symfony", pattern: /(?<![A-Za-z0-9])symfony(?![A-Za-z0-9])/i },
  { canonical: "Elixir", pattern: /(?<![A-Za-z0-9])elixir(?![A-Za-z0-9])/i },
  { canonical: "Scala", pattern: /(?<![A-Za-z0-9])scala(?![A-Za-z0-9])/i },
  // Frontend
  { canonical: "HTML", pattern: /(?<![A-Za-z0-9])html5?(?![A-Za-z0-9])/i },
  { canonical: "CSS", pattern: /(?<![A-Za-z0-9])css3?(?![A-Za-z0-9])/i },
  { canonical: "Sass", pattern: /(?<![A-Za-z0-9])(?:sass|scss)(?![A-Za-z0-9])/i },
  { canonical: "Svelte", pattern: /(?<![A-Za-z0-9])svelte(?![A-Za-z0-9])/i },
  { canonical: "Redux", pattern: /(?<![A-Za-z0-9])redux(?![A-Za-z0-9])/i },
  { canonical: "Webpack", pattern: /(?<![A-Za-z0-9])webpack(?![A-Za-z0-9])/i },
  { canonical: "Vite", pattern: /(?<![A-Za-z0-9])vite(?![A-Za-z0-9])/i },
  // Data, Messaging & ORM
  { canonical: "Elasticsearch", pattern: /(?<![A-Za-z0-9])elasticsearch(?![A-Za-z0-9])/i },
  { canonical: "RabbitMQ", pattern: /(?<![A-Za-z0-9])rabbitmq(?![A-Za-z0-9])/i },
  { canonical: "gRPC", pattern: /(?<![A-Za-z0-9])grpc(?![A-Za-z0-9])/i },
  { canonical: "WebSocket", pattern: /(?<![A-Za-z0-9])websockets?(?![A-Za-z0-9])/i },
  { canonical: "Prisma", pattern: /(?<![A-Za-z0-9])prisma(?![A-Za-z0-9])/i },
  { canonical: "Apache Spark", pattern: /(?<![A-Za-z0-9])(?:apache\s+)?spark(?![A-Za-z0-9])/i },
  { canonical: "Airflow", pattern: /(?<![A-Za-z0-9])airflow(?![A-Za-z0-9])/i },
  { canonical: "Snowflake", pattern: /(?<![A-Za-z0-9])snowflake(?![A-Za-z0-9])/i },
  { canonical: "dbt", pattern: /(?<![A-Za-z0-9])dbt(?![A-Za-z0-9])/i },
  { canonical: "Power BI", pattern: /(?<![A-Za-z0-9])power\s*bi(?![A-Za-z0-9])/i },
  // AI / ML
  { canonical: "TensorFlow", pattern: /(?<![A-Za-z0-9])tensorflow(?![A-Za-z0-9])/i },
  { canonical: "Scikit-learn", pattern: /(?<![A-Za-z0-9])scikit-learn(?![A-Za-z0-9])/i },
  { canonical: "LangChain", pattern: /(?<![A-Za-z0-9])langchain(?![A-Za-z0-9])/i },
  { canonical: "RAG", pattern: /(?<![A-Za-z0-9])rag(?![A-Za-z0-9])/i },
  { canonical: "Hugging Face", pattern: /(?<![A-Za-z0-9])hugging\s*face(?![A-Za-z0-9])/i },
  { canonical: "OpenAI", pattern: /(?<![A-Za-z0-9])openai(?![A-Za-z0-9])/i },
  // DevOps / Cloud / Infra
  { canonical: "Terraform", pattern: /(?<![A-Za-z0-9])terraform(?![A-Za-z0-9])/i },
  { canonical: "Ansible", pattern: /(?<![A-Za-z0-9])ansible(?![A-Za-z0-9])/i },
  { canonical: "Helm", pattern: /(?<![A-Za-z0-9])helm(?![A-Za-z0-9])/i },
  { canonical: "Jenkins", pattern: /(?<![A-Za-z0-9])jenkins(?![A-Za-z0-9])/i },
  { canonical: "GitHub Actions", pattern: /(?<![A-Za-z0-9])github\s+actions(?![A-Za-z0-9])/i },
  { canonical: "Nginx", pattern: /(?<![A-Za-z0-9])nginx(?![A-Za-z0-9])/i },
  { canonical: "Prometheus", pattern: /(?<![A-Za-z0-9])prometheus(?![A-Za-z0-9])/i },
  { canonical: "Grafana", pattern: /(?<![A-Za-z0-9])grafana(?![A-Za-z0-9])/i },
  { canonical: "Datadog", pattern: /(?<![A-Za-z0-9])datadog(?![A-Za-z0-9])/i },
  // Testing & Security
  { canonical: "Playwright", pattern: /(?<![A-Za-z0-9])playwright(?![A-Za-z0-9])/i },
  { canonical: "Cypress", pattern: /(?<![A-Za-z0-9])cypress(?![A-Za-z0-9])/i },
  { canonical: "Selenium", pattern: /(?<![A-Za-z0-9])selenium(?![A-Za-z0-9])/i },
  { canonical: "Jest", pattern: /(?<![A-Za-z0-9])jest(?![A-Za-z0-9])/i },
  { canonical: "Vitest", pattern: /(?<![A-Za-z0-9])vitest(?![A-Za-z0-9])/i },
  { canonical: "OAuth", pattern: /(?<![A-Za-z0-9])oauth2?(?![A-Za-z0-9])/i },
  { canonical: "JWT", pattern: /(?<![A-Za-z0-9])jwt(?![A-Za-z0-9])/i },
];

const CANONICAL_BY_LOWER = new Map<string, SkillPatternEntry>(
  SKILL_DICTIONARY.map((entry) => [entry.canonical.toLowerCase(), entry]),
);

const WEAK_QUALIFIER_REGEX =
  /(?<![A-Za-z0-9])(basic|beginner|learning|familiar|novice|introductory|entry[- ]level|cơ bản|đang học|mới học|làm quen)(?![A-Za-z0-9])/i;
const STRONG_QUALIFIER_REGEX =
  /(?<![A-Za-z0-9])(experienced|strong|proficient|expert|mastery|advanced|senior|lead|solid|production|chuyên sâu|thành thạo|vững)(?![A-Za-z0-9])/i;
const PRODUCTION_CONTEXT_REGEX =
  /(?<![A-Za-z0-9])(?:\d+\+?\s*(?:years?|yrs?|năm)|enterprise|production|architecture|microservices|scale|distributed|optimization|indexing|hardening)(?![A-Za-z0-9])/i;
const POSTFIX_WEAK_REGEX =
  /^\s*(?:\(|\[|-|–|:)?\s*(?:basic|beginner|learning|familiar|novice|entry[- ]level|cơ bản|đang học|mới học|làm quen)(?![A-Za-z0-9])/i;

interface SkillResourceInfo {
  titleEn: string;
  titleVi: string;
  url: string;
  type: "Docs" | "Course" | "Project";
}

const SKILL_RESOURCES: Record<string, SkillResourceInfo> = {
  javascript: {
    titleEn: "MDN Modern JavaScript Guide & Event Loop Deep Dive",
    titleVi: "Tài liệu JavaScript Hiện đại & Cơ chế Event Loop (MDN)",
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide",
    type: "Docs",
  },
  typescript: {
    titleEn: "TypeScript Handbook: Generics, Narrowing & Strict Types",
    titleVi: "Sổ tay TypeScript: Generics, Type Narrowing & Strict Mode",
    url: "https://www.typescriptlang.org/docs/handbook/intro.html",
    type: "Docs",
  },
  react: {
    titleEn: "React Official Learn Track: Hooks, Concurrent UI & Architecture",
    titleVi: "Lộ trình React Chính thức: Hooks, Concurrent UI & Kiến trúc",
    url: "https://react.dev/learn",
    type: "Course",
  },
  "next.js": {
    titleEn: "Next.js App Router, Server Components & Streaming Course",
    titleVi: "Khóa học Next.js App Router, Server Components & Streaming",
    url: "https://nextjs.org/learn",
    type: "Course",
  },
  "node.js": {
    titleEn: "Node.js Official Learn: Async Streams, Diagnostics & REST",
    titleVi: "Node.js Chính thức: Bất đồng bộ, Tối ưu Hiệu năng & REST API",
    url: "https://nodejs.org/en/learn/getting-started/introduction-to-nodejs",
    type: "Docs",
  },
  python: {
    titleEn: "Official Python Tutorial & Production Packaging Guide",
    titleVi: "Hướng dẫn Python Chuẩn & Thiết kế Dịch vụ Thực chiến",
    url: "https://docs.python.org/3/tutorial/",
    type: "Docs",
  },
  java: {
    titleEn: "Dev.java Modern Java 21 Concurrency & JVM Tuning",
    titleVi: "Java 21 Hiện đại: Đa luồng, Virtual Threads & Tối ưu JVM",
    url: "https://dev.java/learn/",
    type: "Docs",
  },
  "spring boot": {
    titleEn: "Spring Academy & Official Spring Boot Microservices Guides",
    titleVi: "Hướng dẫn Xây dựng Microservices với Spring Boot",
    url: "https://spring.io/guides",
    type: "Course",
  },
  "c#": {
    titleEn: "Microsoft Learn: Modern C# Asynchronous & Enterprise Patterns",
    titleVi: "Microsoft Learn: Lập trình C# Hiện đại & Kiến trúc Doanh nghiệp",
    url: "https://learn.microsoft.com/en-us/dotnet/csharp/",
    type: "Docs",
  },
  ".net": {
    titleEn: "ASP.NET Core Cloud-Native Web APIs & Performance Architecture",
    titleVi: "Kiến trúc Web API Hiệu năng cao với ASP.NET Core (.NET 8)",
    url: "https://learn.microsoft.com/en-us/aspnet/core/",
    type: "Course",
  },
  "c++": {
    titleEn: "LearnCpp & Modern C++17/20 Memory Safety & Concurrency",
    titleVi: "Lập trình C++17/20 Hiện đại: Quản lý Bộ nhớ & Đa luồng",
    url: "https://www.learncpp.com/",
    type: "Course",
  },
  golang: {
    titleEn: "Go Official Tour, Goroutines & High-Throughput Services",
    titleVi: "Lộ trình Golang: Goroutines, Channels & Hệ thống Phân tán",
    url: "https://go.dev/doc/tutorial/",
    type: "Docs",
  },
  rust: {
    titleEn: "The Rust Programming Language Book (Ownership & Async)",
    titleVi: "Sách Ngôn ngữ Rust: Ownership, Lifetimes & Bất đồng bộ",
    url: "https://doc.rust-lang.org/book/",
    type: "Docs",
  },
  sql: {
    titleEn: "PostgreSQL & Modern SQL Indexing, Window Functions & Plans",
    titleVi: "Tối ưu Truy vấn SQL, Indexing & Window Functions Thực chiến",
    url: "https://use-the-index-luke.com/",
    type: "Course",
  },
  postgresql: {
    titleEn: "PostgreSQL Official Tutorial, Partitioning & EXPLAIN ANALYZE",
    titleVi: "Tài liệu PostgreSQL: Phân mảnh Dữ liệu & Tối ưu EXPLAIN ANALYZE",
    url: "https://www.postgresql.org/docs/current/tutorial.html",
    type: "Docs",
  },
  docker: {
    titleEn: "Docker Multi-Stage Builds & Container Hardening Workshop",
    titleVi: "Thực hành Docker Multi-Stage Builds & Đóng gói Dịch vụ",
    url: "https://docs.docker.com/get-started/",
    type: "Project",
  },
  kubernetes: {
    titleEn: "Kubernetes Official Tutorials: Deployments, Services & Autoscaling",
    titleVi: "Thực hành Kubernetes: Quản lý Cluster, Ingress & Autoscaling",
    url: "https://kubernetes.io/docs/tutorials/",
    type: "Docs",
  },
  aws: {
    titleEn: "AWS Skill Builder: IAM, VPC, ECS/EKS & Well-Architected Labs",
    titleVi: "AWS Well-Architected Labs: Thiết kế Hạ tầng IAM, VPC & EKS",
    url: "https://aws.amazon.com/getting-started/hands-on/",
    type: "Project",
  },
  cloud: {
    titleEn: "Cloud Native Computing Foundation (CNCF) Cloud Architecture Guide",
    titleVi: "Kiến trúc Cloud-Native, Khả năng Chịu lỗi & Tự động Mở rộng",
    url: "https://landscape.cncf.io/guide",
    type: "Docs",
  },
  security: {
    titleEn: "OWASP Top 10, Zero-Trust OAuth2/OIDC & DevSecOps Hardening",
    titleVi: "Bảo mật Ứng dụng OWASP Top 10, OAuth2/OIDC & DevSecOps",
    url: "https://owasp.org/www-project-top-ten/",
    type: "Docs",
  },
  ai: {
    titleEn: "Vercel AI SDK & Production RAG / Agentic Workflows Guide",
    titleVi: "Xây dựng Ứng dụng LLM, RAG & AI Agents Thực chiến",
    url: "https://sdk.vercel.ai/docs",
    type: "Project",
  },
  "machine learning": {
    titleEn: "Google Machine Learning Crash Course & Evaluation Pipelines",
    titleVi: "Khóa học Machine Learning Thực tiễn từ Google Developers",
    url: "https://developers.google.com/machine-learning/crash-course",
    type: "Course",
  },
  pytorch: {
    titleEn: "PyTorch Official Recipes: Model Training, Fine-Tuning & Serving",
    titleVi: "Thực hành PyTorch: Huấn luyện, Tinh chỉnh & Phục vụ Mô hình",
    url: "https://pytorch.org/tutorials/",
    type: "Course",
  },
  microservices: {
    titleEn: "Microservices.io Patterns: Saga, Circuit Breaker & Outbox",
    titleVi: "Mẫu Thiết kế Microservices: Saga, Circuit Breaker & Event-Driven",
    url: "https://microservices.io/patterns/index.html",
    type: "Docs",
  },
  tester: {
    titleEn: "Playwright End-to-End & API Contract Automation Guide",
    titleVi: "Tự động hóa Kiểm thử E2E & API với Playwright",
    url: "https://playwright.dev/docs/intro",
    type: "Project",
  },
  design: {
    titleEn: "WCAG 2.2 Accessibility & Scalable Design Systems Handbook",
    titleVi: "Thiết kế Design System Đa nền tảng & Chuẩn Truy cập WCAG 2.2",
    url: "https://www.w3.org/WAI/standards-guidelines/wcag/",
    type: "Docs",
  },
  figma: {
    titleEn: "Figma Design Systems: Variables, Auto Layout & Component Tokens",
    titleVi: "Làm chủ Figma: Variables, Auto Layout & Thư viện Component",
    url: "https://help.figma.com/hc/en-us/categories/360002051613",
    type: "Course",
  },
  "tailwind css": {
    titleEn: "Tailwind CSS Utility Architecture & Responsive Design Tokens",
    titleVi: "Tài liệu Tailwind CSS: Thiết kế Responsive & Hệ thống Token",
    url: "https://tailwindcss.com/docs",
    type: "Docs",
  },
  "ci/cd": {
    titleEn: "GitHub Actions Automated Testing, Security Scanning & Releases",
    titleVi: "Tự động hóa CI/CD với GitHub Actions, Kiểm thử & Triển khai",
    url: "https://docs.github.com/en/actions",
    type: "Project",
  },
  linux: {
    titleEn: "Linux Journey: Networking, Process Profiling & Shell Automation",
    titleVi: "Quản trị Hệ thống Linux, Mạng & Tối ưu Tiến trình",
    url: "https://linuxjourney.com/",
    type: "Course",
  },
};

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSkillRegex(skill: string): RegExp {
  const known = CANONICAL_BY_LOWER.get(skill.trim().toLowerCase());
  if (known) {
    return known.pattern;
  }
  const escaped = escapeRegExp(skill.trim());
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9+#])`, "i");
}

function canonicalizeSkillName(skill: string): string {
  const trimmed = skill.trim();
  const known = CANONICAL_BY_LOWER.get(trimmed.toLowerCase());
  return known ? known.canonical : trimmed;
}

function deduplicateSkills(skills: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const raw of skills) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const canonical = canonicalizeSkillName(trimmed);
    const key = canonical.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      output.push(canonical);
    }
  }
  return output;
}

const NEGATION_PREFIX_REGEX =
  /(?<![A-Za-z0-9])(?:no\s+(?:prior\s+)?(?:experience|knowledge|exposure|background|hands[- ]on)|never\s+(?:used|worked)|haven'?t\s+(?:used|worked)|have\s+not\s+(?:used|worked)|without\s+(?:any\s+)?(?:experience\s+(?:in|with)\s+)?|not\s+(?:familiar|experienced|proficient)|lack(?:s|ing)?\s+(?:experience\s+(?:in|with)\s+)?|chưa\s+(?:có\s+kinh\s+nghiệm|từng\s+(?:dùng|làm|sử\s+dụng)|sử\s+dụng|biết|làm\s+việc)|không\s+(?:có\s+kinh\s+nghiệm|biết|dùng|sử\s+dụng))(?![A-Za-z0-9])/i;

function isClauseNegatedForSkill(clause: string, matchIndex: number): boolean {
  const before = clause.slice(Math.max(0, matchIndex - 80), matchIndex);
  const recentSegment = before.split(/[,;()]|\band\b|\bvà\b/i).pop() ?? before;
  return NEGATION_PREFIX_REGEX.test(recentSegment);
}

/**
 * Returns true if `skill` appears in `cvText` outside of a negated clause
 * (e.g., ignores "No experience with Kubernetes" or "Chưa từng dùng AWS").
 */
export function hasPositiveSkillInText(skill: string, cvText: string): boolean {
  if (!cvText || !cvText.trim()) {
    return false;
  }
  const skillPattern = buildSkillRegex(skill);
  const clauses = cvText.split(/(?:\.(?=\s|$)|[!?;\n\r•]+)/);
  for (const clause of clauses) {
    const match = skillPattern.exec(clause);
    if (!match || match.index === undefined) {
      continue;
    }
    if (!isClauseNegatedForSkill(clause, match.index)) {
      return true;
    }
  }
  return false;
}

export function extractSkillsFromText(cvText: string): string[] {
  if (!cvText || !cvText.trim()) {
    return [];
  }

  const found: string[] = [];
  for (const entry of SKILL_DICTIONARY) {
    if (hasPositiveSkillInText(entry.canonical, cvText)) {
      found.push(entry.canonical);
    }
  }
  return found;
}

export function validateGapInput(
  input: Partial<GapAnalysisInput>,
): { valid: true } | { valid: false; error: string } {
  if (!input || typeof input.targetRole !== "string" || !input.targetRole.trim()) {
    return {
      valid: false,
      error: "Please select a target job or enter a target role.",
    };
  }

  const hasCvText =
    typeof input.cvText === "string" && input.cvText.trim().length > 0;
  const nonEmptySkills = Array.isArray(input.currentSkills)
    ? input.currentSkills.filter(
        (item): item is string => typeof item === "string" && item.trim().length > 0,
      )
    : [];

  if (!hasCvText && nonEmptySkills.length === 0) {
    return {
      valid: false,
      error: "Please provide your CV text or select at least one current skill.",
    };
  }

  return { valid: true };
}

function isSkillWeakInCv(skill: string, cvText: string): boolean {
  if (!cvText || !cvText.trim()) {
    return false;
  }

  const skillPattern = buildSkillRegex(skill);
  const clauses = cvText.split(/(?:\.(?=\s|$)|[!?;\n\r•]+)/);

  for (const clause of clauses) {
    const match = skillPattern.exec(clause);
    if (!match || match.index === undefined) {
      continue;
    }

    const idx = match.index;
    const matchedLen = match[0].length;
    const before = clause.slice(Math.max(0, idx - 65), idx);
    const beforeSinceComma = before.split(",").pop() ?? "";
    const after = clause.slice(idx + matchedLen, idx + matchedLen + 32);

    if (WEAK_QUALIFIER_REGEX.test(beforeSinceComma)) {
      return true;
    }

    if (
      WEAK_QUALIFIER_REGEX.test(before) &&
      !STRONG_QUALIFIER_REGEX.test(before)
    ) {
      return true;
    }

    if (POSTFIX_WEAK_REGEX.test(after)) {
      return true;
    }
  }

  return false;
}

function inferRequiredSkillsFromRole(
  targetRole: string,
  jobDescription?: string,
): string[] {
  const mentioned = extractSkillsFromText(
    `${targetRole} ${jobDescription ?? ""}`,
  );
  const roleLower = targetRole.toLowerCase();

  let archetype: string[] = [
    "TypeScript",
    "SQL",
    "REST API",
    "Docker",
    "Cloud",
    "Git",
  ];

  if (/(ai|llm|machine learning|mlops|data|nlp|vision)/i.test(roleLower)) {
    archetype = ["AI", "Python", "Machine Learning", "PyTorch", "Docker", "Cloud"];
  } else if (/(frontend|front-end|ui|ux|react|vue|angular|web)/i.test(roleLower)) {
    archetype = ["TypeScript", "React", "Next.js", "Tailwind CSS", "REST API"];
  } else if (/(fullstack|full-stack)/i.test(roleLower)) {
    archetype = [
      "TypeScript",
      "React",
      "Next.js",
      "Node.js",
      "PostgreSQL",
      "Docker",
    ];
  } else if (/(devops|sre|cloud|platform|infra)/i.test(roleLower)) {
    archetype = ["Cloud", "AWS", "Kubernetes", "Docker", "CI/CD", "Linux"];
  } else if (/(security|devsecops|cyber)/i.test(roleLower)) {
    archetype = ["Security", "Cloud", "AWS", "Kubernetes", "Docker", "Linux"];
  } else if (/(qa|tester|sdet|test|quality)/i.test(roleLower)) {
    archetype = ["Tester", "TypeScript", "SQL", "REST API", "CI/CD"];
  } else if (/(design|figma|product designer)/i.test(roleLower)) {
    archetype = ["Design", "Figma", "React", "Tailwind CSS"];
  } else if (/(c#|\.net|dotnet)/i.test(roleLower)) {
    archetype = ["C#", ".NET", "SQL", "Cloud", "Microservices"];
  } else if (/(java|spring)/i.test(roleLower)) {
    archetype = ["Java", "Spring Boot", "SQL", "Microservices", "Cloud"];
  } else if (/(golang|\bgo\b)/i.test(roleLower)) {
    archetype = ["Golang", "PostgreSQL", "Docker", "Kubernetes", "AWS"];
  } else if (/(c\+\+|embedded|firmware)/i.test(roleLower)) {
    archetype = ["C++", "Linux", "Docker", "Security"];
  } else if (/(backend|back-end|server|distributed)/i.test(roleLower)) {
    archetype = [
      "Node.js",
      "TypeScript",
      "PostgreSQL",
      "Docker",
      "REST API",
      "Microservices",
    ];
  }

  return deduplicateSkills([...mentioned, ...archetype]).slice(0, 6);
}

export function sanitizeResourceUrl(
  url: string,
  fallbackQuery = "developer",
): string {
  void fallbackQuery;
  if (typeof url !== "string") {
    return "https://roadmap.sh";
  }

  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    return "https://roadmap.sh";
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return trimmed;
    }
  } catch {
    // Malformed URL
  }

  return "https://roadmap.sh";
}

const TRUSTED_RESOURCE_HOSTS = new Set<string>([
  "roadmap.sh",
  "github.com",
  "developer.mozilla.org",
  "react.dev",
  "nextjs.org",
  "typescriptlang.org",
  "nodejs.org",
  "docs.python.org",
  "postgresql.org",
  "docs.docker.com",
  "kubernetes.io",
  "aws.amazon.com",
  "learn.microsoft.com",
  "cloud.google.com",
  "redis.io",
  "graphql.org",
  "pytorch.org",
  "owasp.org",
  "playwright.dev",
  "figma.com",
  "tailwindcss.com",
  "spring.io",
  "go.dev",
  "doc.rust-lang.org",
  "kafka.apache.org",
  "vuejs.org",
  "angular.dev",
  "web.dev",
  "martinfowler.com",
  "microservices.io",
  "12factor.net",
  "coursera.org",
  "freecodecamp.org",
  "dev.mysql.com",
  "mongodb.com",
  "learn.mongodb.com",
  "git-scm.com",
  "docs.oracle.com",
  "cppreference.com",
  "en.cppreference.com",
  "scikit-learn.org",
  "huggingface.co",
  "linuxjourney.com",
  "ml-ops.org",
]);

export function isTrustedResourceHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^www\./, "");
  if (!host) return false;
  if (TRUSTED_RESOURCE_HOSTS.has(host)) return true;
  for (const trusted of TRUSTED_RESOURCE_HOSTS) {
    if (host.endsWith(`.${trusted}`)) {
      return true;
    }
  }
  return false;
}

export function resolveVerifiedResourceUrl(
  url: string,
  skillsCovered: string[] = [],
  locale: "en" | "vi" = "en",
): string {
  const safe = sanitizeResourceUrl(url);
  try {
    const parsed = new URL(safe);
    if (isTrustedResourceHost(parsed.hostname)) {
      return safe;
    }
  } catch {
    // Fall through to verified fallback
  }

  for (const skill of skillsCovered) {
    const trimmed = typeof skill === "string" ? skill.trim() : "";
    if (!trimmed) continue;
    const entry = SKILL_RESOURCES[trimmed.toLowerCase()];
    if (entry) {
      return entry.url;
    }
  }

  if (skillsCovered.length > 0 && skillsCovered[0]?.trim()) {
    return getResourceForSkill(skillsCovered[0].trim(), locale).url;
  }

  return "https://roadmap.sh";
}

function sanitizeRoadmapResources(
  roadmap: RoadmapMilestone[],
  locale: "en" | "vi" = "en",
): RoadmapMilestone[] {
  return roadmap.map((milestone) => ({
    ...milestone,
    resources: milestone.resources.map((resource) => ({
      ...resource,
      url: resolveVerifiedResourceUrl(
        resource.url,
        milestone.skillsCovered ?? [],
        locale,
      ),
    })),
  }));
}

function getResourceForSkill(
  skill: string,
  locale: "en" | "vi",
): { title: string; url: string; type: "Docs" | "Course" | "Project" } {
  const entry = SKILL_RESOURCES[skill.toLowerCase()];
  if (entry) {
    return {
      title: locale === "vi" ? entry.titleVi : entry.titleEn,
      url: entry.url,
      type: entry.type,
    };
  }

  return {
    title:
      locale === "vi"
        ? `Lộ trình thực hành & tài liệu chuẩn về ${skill}`
        : `Official ${skill} Architecture & Hands-On Roadmap`,
    url: `https://roadmap.sh/search?q=${encodeURIComponent(skill)}`,
    type: "Docs",
  };
}

function buildMockRoadmap(params: {
  targetRole: string;
  matchedSkills: string[];
  missingSkills: string[];
  weakSkills: string[];
  effectiveRequired: string[];
  locale: "en" | "vi";
}): RoadmapMilestone[] {
  const {
    targetRole,
    matchedSkills,
    missingSkills,
    weakSkills,
    effectiveRequired,
    locale,
  } = params;
  const isVi = locale === "vi";
  const milestones: RoadmapMilestone[] = [];

  if (missingSkills.length > 0) {
    const primaryMissing = missingSkills.slice(0, 2);
    const secondaryMissing = missingSkills.slice(2);

    milestones.push({
      phase: isVi ? "Giai đoạn 1 (Tuần 1-3)" : "Phase 1 (Weeks 1-3)",
      title: isVi
        ? `Lấp đầy khoảng cách cốt lõi: ${primaryMissing.join(" & ")}`
        : `Close Core Skill Gaps: ${primaryMissing.join(" & ")}`,
      priority: "High",
      estimatedHours: primaryMissing.length * 14,
      skillsCovered: primaryMissing,
      actionItems: isVi
        ? [
            `Nắm vững kiến trúc nền tảng và quy chuẩn thực tế của ${primaryMissing.join(", ")}.`,
            `Xây dựng 1 microservice hoặc module thực chiến áp dụng ${primaryMissing[0]} có kiểm thử tự động.`,
            `Viết tài liệu kỹ thuật giải thích các quyết định thiết kế cho vị trí ${targetRole}.`,
          ]
        : [
            `Study core production patterns and best practices for ${primaryMissing.join(", ")}.`,
            `Build a focused hands-on module demonstrating ${primaryMissing[0]} with automated tests.`,
            `Document trade-offs and operational checklists expected of a ${targetRole}.`,
          ],
      resources: primaryMissing.map((s) => getResourceForSkill(s, locale)),
    });

    if (secondaryMissing.length > 0) {
      milestones.push({
        phase: isVi ? "Giai đoạn 2 (Tuần 4-6)" : "Phase 2 (Weeks 4-6)",
        title: isVi
          ? `Mở rộng năng lực hệ thống: ${secondaryMissing.join(" & ")}`
          : `Expand Ecosystem & Infrastructure Mastery: ${secondaryMissing.join(" & ")}`,
        priority: "High",
        estimatedHours: secondaryMissing.length * 12,
        skillsCovered: secondaryMissing,
        actionItems: isVi
          ? [
              `Tích hợp ${secondaryMissing.join(", ")} vào luồng triển khai thực tế.`,
              `Thiết lập logging, bảo mật và đo lường độ trễ ở mức production.`,
            ]
          : [
              `Integrate ${secondaryMissing.join(", ")} into an end-to-end service workflow.`,
              `Configure observability, security controls, and latency benchmarks.`,
            ],
        resources: secondaryMissing.map((s) => getResourceForSkill(s, locale)),
      });
    }
  }

  if (weakSkills.length > 0) {
    const phaseNumber = milestones.length + 1;
    const weekRange =
      phaseNumber === 1 ? "1-2" : phaseNumber === 2 ? "4-5" : "7-8";
    milestones.push({
      phase: isVi
        ? `Giai đoạn ${phaseNumber} (Tuần ${weekRange})`
        : `Phase ${phaseNumber} (Weeks ${weekRange})`,
      title: isVi
        ? `Nâng cấp kỹ năng từ cơ bản lên chuyên sâu: ${weakSkills.join(", ")}`
        : `Deepen Production Proficiency: ${weakSkills.join(", ")}`,
      priority: "Medium",
      estimatedHours: weakSkills.length * 10,
      skillsCovered: weakSkills,
      actionItems: isVi
        ? [
            `Chuyển hóa kiến thức cơ bản về ${weakSkills.join(", ")} sang xử lý tải cao, tối ưu hiệu năng và xử lý lỗi.`,
            `Thực hiện tối ưu hóa truy vấn/cấu hình và bổ sung số liệu đo lường cụ thể vào CV.`,
          ]
        : [
            `Move beyond fundamentals in ${weakSkills.join(", ")} by practicing concurrency, performance tuning, and failure recovery.`,
            `Replace "basic/familiar" CV bullets with measurable latency or reliability outcomes.`,
          ],
      resources: weakSkills.map((s) => getResourceForSkill(s, locale)),
    });
  }

  while (milestones.length < 3) {
    const idx = milestones.length + 1;
    if (idx === 1 || (milestones.length === 1 && weakSkills.length === 0)) {
      const focusSkills =
        matchedSkills.length > 0
          ? matchedSkills.slice(0, 2)
          : effectiveRequired.slice(0, 2);
      milestones.push({
        phase: isVi
          ? `Giai đoạn ${idx} (Tuần ${idx * 2 - 1}-${idx * 2})`
          : `Phase ${idx} (Weeks ${idx * 2 - 1}-${idx * 2})`,
        title: isVi
          ? `Tối ưu kiến trúc & chiều sâu hệ thống (${focusSkills.join(" + ")})`
          : `Advanced Architecture & Scale Patterns (${focusSkills.join(" + ")})`,
        priority: "Medium",
        estimatedHours: 16,
        skillsCovered: focusSkills,
        actionItems: isVi
          ? [
              `Kết hợp ${focusSkills.join(" và ")} trong bài toán thiết kế hệ thống chịu tải cao.`,
              `Áp dụng kiểm thử tích hợp, caching và quy chuẩn bảo mật hiện đại.`,
            ]
          : [
              `Combine ${focusSkills.join(" and ")} in a production-grade system design benchmark.`,
              `Add integration test coverage, caching strategies, and security hardening.`,
            ],
        resources: focusSkills.map((s) => getResourceForSkill(s, locale)),
      });
    } else {
      const capstoneSkills = effectiveRequired.slice(0, 3);
      milestones.push({
        phase: isVi
          ? `Giai đoạn ${idx} (Tuần ${idx * 2 + 1}-${idx * 2 + 2})`
          : `Phase ${idx} (Weeks ${idx * 2 + 1}-${idx * 2 + 2})`,
        title: isVi
          ? `Dự án Capstone & Chuẩn bị Phỏng vấn ${targetRole}`
          : `Portfolio Capstone & ${targetRole} Interview Readiness`,
        priority: milestones.length >= 2 ? "Optional" : "Medium",
        estimatedHours: 18,
        skillsCovered: capstoneSkills,
        actionItems: isVi
          ? [
              `Hoàn thiện dự án tổng hợp bao phủ ${capstoneSkills.join(", ")} kèm sơ đồ kiến trúc trên GitHub.`,
              `Cập nhật CV theo hướng nêu bật tác động định lượng và luyện phỏng vấn System Design.`,
            ]
          : [
              `Ship an end-to-end showcase repository combining ${capstoneSkills.join(", ")} with architecture diagrams.`,
              `Tailor your CV impact metrics and practice system design scenarios for ${targetRole}.`,
            ],
        resources: [
          {
            title: isVi
              ? "Cẩm nang Thiết kế Hệ thống & Chuẩn bị Phỏng vấn Kỹ sư"
              : "System Design Primer & Production Readiness Checklist",
            url: "https://github.com/donnemartin/system-design-primer",
            type: "Project",
          },
          ...(capstoneSkills[0]
            ? [getResourceForSkill(capstoneSkills[0], locale)]
            : []),
        ],
      });
    }
  }

  if (milestones.length === 3 && missingSkills.length >= 3 && weakSkills.length > 0) {
    const capstoneSkills = effectiveRequired.slice(0, 3);
    milestones.push({
      phase: isVi ? "Giai đoạn 4 (Tuần 9-10)" : "Phase 4 (Weeks 9-10)",
      title: isVi
        ? `Dự án Thực chiến Tổng hợp cho vị trí ${targetRole}`
        : `End-to-End Capstone Project for ${targetRole}`,
      priority: "Optional",
      estimatedHours: 16,
      skillsCovered: capstoneSkills,
      actionItems: isVi
        ? [
            `Triển khai dự án hoàn chỉnh tích hợp ${capstoneSkills.join(", ")} và viết báo cáo đo kiểm hiệu năng.`,
          ]
        : [
            `Deploy an integrated portfolio service combining ${capstoneSkills.join(", ")} with benchmark metrics.`,
          ],
      resources: [
        {
          title: isVi
            ? "System Design Primer — Các mẫu kiến trúc thực tế"
            : "System Design Primer — Scalable Architecture Case Studies",
          url: "https://github.com/donnemartin/system-design-primer",
          type: "Project",
        },
      ],
    });
  }

  return milestones.slice(0, 4);
}

function extractEvidenceClause(
  skill: string,
  cvText: string,
  locale: "en" | "vi",
): string {
  const skillPattern = buildSkillRegex(skill);
  const clauses = cvText.split(/(?:\.(?=\s|$)|[!?;\n\r•]+)/);
  for (const clause of clauses) {
    if (skillPattern.test(clause)) {
      const trimmed = clause.trim();
      if (trimmed.length > 0) {
        return trimmed.length > 160 ? `${trimmed.slice(0, 157)}...` : trimmed;
      }
    }
  }
  return locale === "vi"
    ? "Đã chọn trong danh sách kỹ năng"
    : "Listed in selected skills";
}

function normalizeEvidenceText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[•·▪◦]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Verifies that an LLM-quoted CV snippet is actually present in the CV
 * (whitespace/bullet-normalized) and not part of a negated statement.
 */
export function isQuoteGroundedInCv(quote: string, cvText: string): boolean {
  if (!quote || !cvText) return false;
  if (NEGATION_PREFIX_REGEX.test(quote)) return false;
  const normalizedQuote = normalizeEvidenceText(quote);
  if (normalizedQuote.length < 4) return false;
  return normalizeEvidenceText(cvText).includes(normalizedQuote);
}

function hasStrongOrProductionContextForSkill(
  skill: string,
  cvText: string,
): boolean {
  if (!cvText || !cvText.trim()) {
    return false;
  }

  const skillPattern = buildSkillRegex(skill);
  const clauses = cvText.split(/(?:\.(?=\s|$)|[!?;\n\r•]+)/);
  for (const clause of clauses) {
    if (!skillPattern.test(clause)) {
      continue;
    }
    if (
      STRONG_QUALIFIER_REGEX.test(clause) ||
      PRODUCTION_CONTEXT_REGEX.test(clause)
    ) {
      return true;
    }
  }

  return false;
}

interface RequiredSkillEntry {
  skill: string;
  category: SkillCategory;
}

function resolveRequiredSkillEntries(
  input: GapAnalysisInput,
): RequiredSkillEntry[] {
  const rawMust = input.mustHaveSkills ?? [];
  const rawNice = input.niceToHaveSkills ?? [];

  if (rawMust.length > 0 || rawNice.length > 0) {
    const mustHave = deduplicateSkills(rawMust);
    const mustLower = new Set(mustHave.map((s) => s.toLowerCase()));
    const niceToHave = deduplicateSkills(rawNice).filter(
      (s) => !mustLower.has(s.toLowerCase()),
    );

    return [
      ...mustHave.map((skill) => ({ skill, category: "must_have" as const })),
      ...niceToHave.map((skill) => ({
        skill,
        category: "nice_to_have" as const,
      })),
    ];
  }

  const fallback =
    input.requiredSkills && input.requiredSkills.length > 0
      ? deduplicateSkills(input.requiredSkills)
      : inferRequiredSkillsFromRole(input.targetRole, input.jobDescription);

  return fallback.map((skill) => ({ skill, category: "must_have" as const }));
}

function buildDeterministicSummary(params: {
  targetRole: string;
  matchScore: number;
  matchedSkills: string[];
  weakSkills: string[];
  missingSkills: string[];
  requiredCount: number;
  roadmapCount: number;
  locale: "en" | "vi";
}): string {
  const {
    targetRole,
    matchScore,
    matchedSkills,
    weakSkills,
    missingSkills,
    requiredCount,
    roadmapCount,
    locale,
  } = params;

  return locale === "vi"
    ? `Hồ sơ của bạn đạt độ phù hợp ${matchScore}% cho vị trí ${targetRole}. Bạn đã đáp ứng tốt ${matchedSkills.length}/${requiredCount} kỹ năng cốt lõi${matchedSkills.length > 0 ? ` (${matchedSkills.join(", ")})` : ""}${weakSkills.length > 0 ? `, cần củng cố chiều sâu thực chiến cho ${weakSkills.join(", ")}` : ""}${missingSkills.length > 0 ? ` và ưu tiên bổ sung ${missingSkills.join(", ")} theo lộ trình ${roadmapCount} giai đoạn bên dưới.` : ". Hãy tập trung nâng tầm thiết kế hệ thống để sẵn sàng bứt phá ở vòng phỏng vấn."}`
    : `Your profile achieves a ${matchScore}% match for ${targetRole}. You solidly cover ${matchedSkills.length} of ${requiredCount} core requirements${matchedSkills.length > 0 ? ` (${matchedSkills.join(", ")})` : ""}${weakSkills.length > 0 ? `, should deepen production proficiency in ${weakSkills.join(", ")}` : ""}${missingSkills.length > 0 ? `, and should prioritize closing gaps in ${missingSkills.join(", ")} across the ${roadmapCount}-phase roadmap below.` : ". Focus on system design depth and measurable impact metrics for top-tier interviews."}`;
}

export function analyzeGapMock(
  input: GapAnalysisInput,
  fallbackReason: "no_api_key" | "provider_error" = "no_api_key",
): GapAnalysisResult {
  const locale: "en" | "vi" = input.locale === "vi" ? "vi" : "en";
  const cvText = input.cvText ?? "";
  const extractedCvSkills = extractSkillsFromText(cvText);
  const explicitSkills = deduplicateSkills(input.currentSkills ?? []);
  const candidateSkills = deduplicateSkills([
    ...explicitSkills,
    ...extractedCvSkills,
  ]);

  const requiredEntries = resolveRequiredSkillEntries(input);
  const effectiveRequired = requiredEntries.map((entry) => entry.skill);

  const candidateLowerSet = new Set(
    candidateSkills.map((skill) => skill.toLowerCase()),
  );

  const normalizedLevel = normalizeCareerLevel(input.jobLevel);

  const assessments: SkillAssessment[] = requiredEntries.map(
    ({ skill: reqSkill, category }) => {
      const requiredLevel = getRubricRequiredLevel(
        input.rubric,
        reqSkill,
        normalizedLevel,
      );
      const lower = reqSkill.toLowerCase();
      const hasSkill =
        candidateLowerSet.has(lower) || hasPositiveSkillInText(reqSkill, cvText);

      if (!hasSkill) {
        return {
          skill: reqSkill,
          category,
          requiredLevel,
          candidateLevel: 0,
          evidenceQuote: null,
          estimatedGapHours: requiredLevel * 6,
        };
      }

      if (isSkillWeakInCv(reqSkill, cvText)) {
        const candidateLevel = Math.max(1, requiredLevel - 2);
        return {
          skill: reqSkill,
          category,
          requiredLevel,
          candidateLevel,
          evidenceQuote: extractEvidenceClause(reqSkill, cvText, locale),
          estimatedGapHours: (requiredLevel - candidateLevel) * 6,
        };
      }

      const inCv = hasPositiveSkillInText(reqSkill, cvText);
      const isStrong = inCv
        ? hasStrongOrProductionContextForSkill(reqSkill, cvText)
        : STRONG_QUALIFIER_REGEX.test(cvText) ||
          PRODUCTION_CONTEXT_REGEX.test(cvText);
      const candidateLevel =
        requiredLevel <= 3 || isStrong ? requiredLevel : 3;

      return {
        skill: reqSkill,
        category,
        requiredLevel,
        candidateLevel,
        evidenceQuote: extractEvidenceClause(reqSkill, cvText, locale),
        estimatedGapHours:
          candidateLevel >= requiredLevel
            ? 0
            : (requiredLevel - candidateLevel) * 6,
      };
    },
  );

  const scored = computeDeterministicScore(assessments);

  const rawRoadmap = buildMockRoadmap({
    targetRole: input.targetRole,
    matchedSkills: scored.matchedSkills,
    missingSkills: scored.missingSkills,
    weakSkills: scored.weakSkills,
    effectiveRequired,
    locale,
  });
  const roadmap = input.roadmapContext
    ? reconcileRoadmapToBudget(rawRoadmap, input.roadmapContext)
    : rawRoadmap;

  const summary = buildDeterministicSummary({
    targetRole: input.targetRole,
    matchScore: scored.matchScore,
    matchedSkills: scored.matchedSkills,
    weakSkills: scored.weakSkills,
    missingSkills: scored.missingSkills,
    requiredCount: effectiveRequired.length,
    roadmapCount: roadmap.length,
    locale,
  });

  return {
    ...scored,
    extractedCvSkills,
    summary,
    roadmap,
    provider: "mock",
    fallbackReason,
  };
}

const llmRoadmapMilestoneSchema = z.object({
  phase: z.string(),
  title: z.string(),
  priority: z.enum(["High", "Medium", "Optional"]),
  estimatedHours: z.number().int().min(1).max(200),
  skillsCovered: z.array(z.string()),
  actionItems: z.array(z.string()).min(1),
  resources: z
    .array(
      z.object({
        title: z.string(),
        url: z.string(),
        type: z.enum(["Docs", "Course", "Project"]),
      }),
    )
    .min(1),
});

const llmSkillAssessmentSchema = z.object({
  skill: z.string(),
  category: z.enum(["must_have", "nice_to_have"]).default("must_have"),
  requiredLevel: z.number().int().min(1).max(5),
  candidateLevel: z.number().int().min(0).max(5),
  evidenceQuote: z.string().nullable(),
  estimatedGapHours: z.number().int().min(0).max(60),
});

const llmGapAnalysisSchema = z.object({
  skillAssessments: z.array(llmSkillAssessmentSchema).min(1),
  extractedCvSkills: z.array(z.string()),
  summary: z.string(),
  roadmap: z.array(llmRoadmapMilestoneSchema).min(1).max(4),
});

function buildLlmPrompts(
  input: GapAnalysisInput,
  extractedCvSkills: string[],
): { system: string; prompt: string } {
  const locale: "en" | "vi" = input.locale === "vi" ? "vi" : "en";
  const localeLabel = locale === "vi" ? "Vietnamese" : "English";
  const requiredEntries = resolveRequiredSkillEntries(input);
  const mustHaveList = requiredEntries
    .filter((entry) => entry.category === "must_have")
    .map((entry) => entry.skill);
  const niceToHaveList = requiredEntries
    .filter((entry) => entry.category === "nice_to_have")
    .map((entry) => entry.skill);
  const hasSplitSkills =
    (input.mustHaveSkills?.length ?? 0) > 0 ||
    (input.niceToHaveSkills?.length ?? 0) > 0;

  const system = [
    "You are an expert Staff Engineering Career Coach and Technical Hiring Manager.",
    PROMPT_INJECTION_GUARD,
    `Write the summary, milestone phases, titles, action items, and resource titles in ${localeLabel}.`,
    "Instructions:",
    "- Evaluate every required skill inside skillAssessments on a 1-5 scale (requiredLevel 1..5, candidateLevel 0..5 where 0 = absent, 1..2 = basic/weak, 3..5 = solid/advanced).",
    input.rubric
      ? `- Score each skill strictly against the SkillRubric expectations for ${input.rubric.level} (${input.rubric.roleFamily}).`
      : "- Score each skill strictly against the expectations for the target career level.",
    "- Quote verbatim CV evidence in evidenceQuote (or null if absent from the CV).",
    "- STRICT EVIDENCE RULE: If a required skill has NO evidence in the CV text AND is not in Explicit Candidate Skills, you MUST set candidateLevel = 0 and evidenceQuote = null. Do NOT assign candidateLevel 1..5 without CV or Explicit Candidate Skills evidence, and do NOT evaluate skills outside the required skills list.",
    "- Estimate estimatedGapHours (0..60, 0 when candidateLevel >= requiredLevel) and classify category as must_have or nice_to_have.",
    "- Do NOT compute an overall matchScore — the backend computes it deterministically from skillAssessments.",
    "- Generate 3 to 4 actionable RoadmapMilestone phases with real, authoritative documentation/course/project URLs.",
  ].join("\n");

  const prompt = [
    `Analyze the candidate's readiness for the target IT role: "${input.targetRole}"${input.jobLevel ? ` (${input.jobLevel})` : ""}.`,
    input.rubric ? formatRubricForPrompt(input.rubric, locale) : "",
    input.roadmapContext
      ? formatRoadmapContextForPrompt(input.roadmapContext, locale)
      : "",
    hasSplitSkills
      ? [
          `Must-have Skills (category: "must_have"): ${JSON.stringify(mustHaveList)}`,
          `Nice-to-have Skills (category: "nice_to_have"): ${JSON.stringify(niceToHaveList)}`,
        ].join("\n")
      : `Target Required Skills: ${JSON.stringify(mustHaveList)}`,
    typeof input.minYearsExperience === "number" &&
    Number.isFinite(input.minYearsExperience)
      ? `Minimum Years of Experience: ${input.minYearsExperience}`
      : "",
    input.jobDescription
      ? `Job Description:\n${wrapUntrustedContent("untrusted_jd", input.jobDescription, 15000)}`
      : "",
    `Explicit Candidate Skills: ${JSON.stringify(input.currentSkills ?? [])}`,
    `Dictionary-Extracted CV Skills: ${JSON.stringify(extractedCvSkills)}`,
    input.parsedCv
      ? `Structured Parsed CV Profile:\n${redactPiiForLlm(formatParsedCvForPrompt(input.parsedCv))}`
      : "",
    input.cvText?.trim()
      ? `Candidate CV Text:\n${wrapUntrustedContent("untrusted_cv", redactPiiForLlm(input.cvText), 20000)}`
      : "Candidate CV Text:\n(none provided)",
  ]
    .filter(Boolean)
    .join("\n\n");

  return { system, prompt };
}

function mapLlmResult(
  object: z.infer<typeof llmGapAnalysisSchema>,
  input: GapAnalysisInput,
  extractedCvSkills: string[],
  provider: Exclude<GapAiProvider, "mock">,
): GapAnalysisResult {
  const cvText = input.cvText ?? "";
  const explicitSkillsLower = new Set(
    deduplicateSkills(input.currentSkills ?? []).map((skill) =>
      skill.toLowerCase(),
    ),
  );
  const requiredEntries = resolveRequiredSkillEntries(input);
  const normalizedLevel = normalizeCareerLevel(input.jobLevel);

  const llmByLower = new Map<
    string,
    z.infer<typeof llmSkillAssessmentSchema>
  >();
  for (const item of object.skillAssessments) {
    const canonical = canonicalizeSkillName(item.skill);
    if (!canonical) continue;
    const key = canonical.toLowerCase();
    if (!llmByLower.has(key)) {
      llmByLower.set(key, item);
    }
  }

  let overriddenCount = 0;

  const lockedAssessments: SkillAssessment[] = requiredEntries.map(
    ({ skill: reqSkill, category }) => {
      const lower = reqSkill.toLowerCase();
      const llmItem = llmByLower.get(lower);
      const fallbackRequiredLevel = getRubricRequiredLevel(
        input.rubric,
        reqSkill,
        normalizedLevel,
      );

      if (!llmItem) {
        return {
          skill: reqSkill,
          category,
          requiredLevel: fallbackRequiredLevel,
          candidateLevel: 0,
          evidenceQuote: null,
          estimatedGapHours: fallbackRequiredLevel * 6,
        };
      }

      const hasRubricCriterion = Boolean(
        input.rubric?.criteria.some(
          (c) => c.skill.trim().toLowerCase() === lower,
        ),
      );
      const requiredLevel = hasRubricCriterion
        ? fallbackRequiredLevel
        : Number.isFinite(llmItem.requiredLevel) && llmItem.requiredLevel >= 1
          ? Math.min(5, Math.max(1, Math.round(llmItem.requiredLevel)))
          : fallbackRequiredLevel;

      const trimmedQuote =
        typeof llmItem.evidenceQuote === "string"
          ? llmItem.evidenceQuote.trim()
          : "";
      const inExplicitSkills = explicitSkillsLower.has(lower);
      const regexInCv =
        cvText.trim().length > 0 && hasPositiveSkillInText(reqSkill, cvText);
      const quoteInCv =
        trimmedQuote.length > 0 &&
        cvText.length > 0 &&
        isQuoteGroundedInCv(trimmedQuote, cvText);

      const hasEvidence = inExplicitSkills || regexInCv || quoteInCv;

      if (!hasEvidence) {
        if (llmItem.candidateLevel > 0) {
          overriddenCount += 1;
        }
        return {
          skill: reqSkill,
          category,
          requiredLevel,
          candidateLevel: 0,
          evidenceQuote: null,
          estimatedGapHours:
            llmItem.candidateLevel > 0
              ? requiredLevel * 6
              : llmItem.estimatedGapHours,
        };
      }

      return {
        skill: reqSkill,
        category,
        requiredLevel,
        candidateLevel: llmItem.candidateLevel,
        evidenceQuote: trimmedQuote.length > 0 ? trimmedQuote : null,
        estimatedGapHours: llmItem.estimatedGapHours,
      };
    },
  );

  const scored = computeDeterministicScore(lockedAssessments);
  const locale: "en" | "vi" = input.locale === "vi" ? "vi" : "en";
  const sanitizedRoadmap = sanitizeRoadmapResources(object.roadmap, locale);
  const roadmap = input.roadmapContext
    ? reconcileRoadmapToBudget(sanitizedRoadmap, input.roadmapContext)
    : sanitizedRoadmap;
  const summary =
    overriddenCount > 0
      ? buildDeterministicSummary({
          targetRole: input.targetRole,
          matchScore: scored.matchScore,
          matchedSkills: scored.matchedSkills,
          weakSkills: scored.weakSkills,
          missingSkills: scored.missingSkills,
          requiredCount: requiredEntries.length,
          roadmapCount: roadmap.length,
          locale,
        })
      : object.summary;
  return {
    ...scored,
    extractedCvSkills:
      object.extractedCvSkills.length > 0
        ? deduplicateSkills([
            ...extractedCvSkills,
            ...object.extractedCvSkills.filter((skill) =>
              !cvText.trim() ||
              !buildSkillRegex(skill).test(cvText) ||
              hasPositiveSkillInText(skill, cvText),
            ),
          ])
        : extractedCvSkills,
    summary,
    roadmap,
    provider,
    fallbackReason: null,
  };
}

export async function analyzeCareerGap(
  input: GapAnalysisInput,
): Promise<GapAnalysisResult> {
  const validation = validateGapInput(input);
  if (!validation.valid) {
    throw new GapValidationError(validation.error);
  }

  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();

  if (!deepseekKey && !geminiKey && !openAiKey) {
    return analyzeGapMock(input, "no_api_key");
  }

  const extractedCvSkills = extractSkillsFromText(input.cvText ?? "");
  const { system, prompt } = buildLlmPrompts(input, extractedCvSkills);

  const llmResult = await generateStructuredObject({
    schema: llmGapAnalysisSchema,
    system,
    prompt,
    temperature: 0.1,
    maxTokens: 3000,
    timeoutMs: 18_000,
    logTag: "gap-analyzer",
  });

  if (llmResult) {
    return mapLlmResult(
      llmResult.object,
      input,
      extractedCvSkills,
      llmResult.provider,
    );
  }

  return analyzeGapMock(input, "provider_error");
}
