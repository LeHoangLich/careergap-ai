import { parseJson, prisma } from "@/lib/db";

export const CAREER_LEVELS = [
  "Intern",
  "Fresher",
  "Junior",
  "Mid",
  "Senior",
  "Lead",
] as const;

export type CareerLevel = (typeof CAREER_LEVELS)[number];

export type RoleFamily =
  | "backend"
  | "frontend"
  | "fullstack"
  | "ai-ml"
  | "devops-cloud"
  | "general";

export interface RubricCriterion {
  skill: string;
  requiredLevel: number;
  expectationEn: string;
  expectationVi: string;
}

export interface LoadedSkillRubric {
  roleFamily: RoleFamily;
  level: CareerLevel;
  summary: string;
  criteria: RubricCriterion[];
}

const LEVEL_DEFAULT_SCORE: Record<CareerLevel, number> = {
  Intern: 1,
  Fresher: 2,
  Junior: 2,
  Mid: 3,
  Senior: 4,
  Lead: 5,
};

/**
 * Normalizes arbitrary level strings (e.g. "Mid-Senior", "Staff Engineer", "fresher")
 * into one of the canonical 6 CareerLevel values. Defaults to "Mid".
 */
export function normalizeCareerLevel(raw?: string | null): CareerLevel {
  if (!raw) {
    return "Mid";
  }

  const normalized = raw.trim().toLowerCase();
  if (!normalized) {
    return "Mid";
  }

  if (normalized.includes("intern")) {
    return "Intern";
  }
  if (
    normalized.includes("fresher") ||
    normalized.includes("entry") ||
    normalized.includes("graduate")
  ) {
    return "Fresher";
  }
  if (normalized.includes("junior") || /\bjr\b/.test(normalized)) {
    return "Junior";
  }
  if (
    normalized.includes("mid-senior") ||
    normalized.includes("mid senior") ||
    normalized.includes("middle") ||
    /\bmid\b/.test(normalized) ||
    normalized.includes("intermediate")
  ) {
    return "Mid";
  }
  if (
    normalized.includes("lead") ||
    normalized.includes("staff") ||
    normalized.includes("principal") ||
    normalized.includes("architect")
  ) {
    return "Lead";
  }
  if (normalized.includes("senior") || /\bsr\b/.test(normalized)) {
    return "Senior";
  }

  return "Mid";
}

/**
 * Infers the most fitting RoleFamily from the target role title and optional skill list.
 */
export function resolveRoleFamily(
  targetRole: string,
  skills: string[] = [],
): RoleFamily {
  const roleText = targetRole.toLowerCase();
  const skillText = skills.map((s) => s.toLowerCase()).join(" ");

  // Explicit role-title matches take precedence
  if (
    roleText.includes("fullstack") ||
    roleText.includes("full-stack") ||
    roleText.includes("full stack")
  ) {
    return "fullstack";
  }
  if (
    /\b(ai|ml|llm|mlops|nlp|cv)\b/.test(roleText) ||
    roleText.includes("machine learning") ||
    roleText.includes("deep learning") ||
    roleText.includes("data scientist")
  ) {
    return "ai-ml";
  }
  if (
    roleText.includes("devops") ||
    roleText.includes("devsecops") ||
    /\bsre\b/.test(roleText) ||
    roleText.includes("site reliability") ||
    roleText.includes("cloud") ||
    roleText.includes("platform") ||
    roleText.includes("infrastructure")
  ) {
    return "devops-cloud";
  }
  if (
    roleText.includes("frontend") ||
    roleText.includes("front-end") ||
    roleText.includes("front end") ||
    roleText.includes("ui/ux") ||
    roleText.includes("ui engineer")
  ) {
    return "frontend";
  }
  if (
    roleText.includes("backend") ||
    roleText.includes("back-end") ||
    roleText.includes("back end") ||
    roleText.includes("microservices")
  ) {
    return "backend";
  }

  // Fallback to combined role + skills heuristics
  const combined = `${roleText} ${skillText}`;
  const hasFrontend =
    /\b(react|next\.js|nextjs|vue|angular|tailwind|css|html|figma)\b/.test(
      combined,
    );
  const hasBackend =
    /\b(node\.js|nodejs|java|spring|golang|go|c#|\.net|postgresql|mysql|sql|fastapi|django|nestjs|microservices)\b/.test(
      combined,
    );
  const hasAi =
    /\b(pytorch|tensorflow|llm|rag|langchain|ai|mlops|machine learning|hugging\s?face)\b/.test(
      combined,
    );
  const hasDevops =
    /\b(kubernetes|k8s|terraform|aws|gcp|azure|ci\/cd|helm|ansible)\b/.test(
      combined,
    );

  if (hasAi) {
    return "ai-ml";
  }
  if (hasDevops && !hasBackend && !hasFrontend) {
    return "devops-cloud";
  }
  if (hasFrontend && hasBackend) {
    return "fullstack";
  }
  if (hasFrontend) {
    return "frontend";
  }
  if (hasBackend) {
    return "backend";
  }
  if (hasDevops) {
    return "devops-cloud";
  }

  return "general";
}

interface SkillLevelTemplate {
  skill: string;
  levels: Record<
    CareerLevel,
    { requiredLevel: number; en: string; vi: string }
  >;
}

function buildCriteria(
  templates: SkillLevelTemplate[],
  level: CareerLevel,
): RubricCriterion[] {
  return templates.map((tpl) => ({
    skill: tpl.skill,
    requiredLevel: tpl.levels[level].requiredLevel,
    expectationEn: tpl.levels[level].en,
    expectationVi: tpl.levels[level].vi,
  }));
}

const BACKEND_TEMPLATES: SkillLevelTemplate[] = [
  {
    skill: "PostgreSQL",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Write basic SELECT/INSERT/UPDATE queries and simple JOINs",
        vi: "Viết câu lệnh SELECT/INSERT/UPDATE cơ bản và JOIN đơn giản",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Design normalized tables, foreign keys, and basic WHERE/ORDER queries",
        vi: "Thiết kế bảng chuẩn hóa, khóa ngoại và truy vấn lọc/sắp xếp cơ bản",
      },
      Junior: {
        requiredLevel: 2,
        en: "Use transactions, migrations, and basic B-tree indexes for CRUD APIs",
        vi: "Sử dụng transaction, migration và B-tree index cơ bản cho CRUD API",
      },
      Mid: {
        requiredLevel: 3,
        en: "Design composite indexes, handle N+1 queries, and tune slow SQL",
        vi: "Thiết kế composite index, xử lý N+1 query và tối ưu truy vấn chậm",
      },
      Senior: {
        requiredLevel: 4,
        en: "Optimize with EXPLAIN ANALYZE, indexing strategies, partitioning, and lock-safe migrations",
        vi: "Tối ưu bằng EXPLAIN ANALYZE, chiến lược đánh index, partitioning và migration an toàn lock",
      },
      Lead: {
        requiredLevel: 5,
        en: "Architect multi-region replication, sharding, read/write splitting, and capacity planning",
        vi: "Kiến trúc replication đa vùng, sharding, tách đọc/ghi và hoạch định dung lượng",
      },
    },
  },
  {
    skill: "Docker",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Run existing containers and use docker-compose for local dev",
        vi: "Chạy container có sẵn và dùng docker-compose cho môi trường dev",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Write a basic Dockerfile and manage environment variables",
        vi: "Viết Dockerfile cơ bản và cấu hình biến môi trường",
      },
      Junior: {
        requiredLevel: 2,
        en: "Compose multi-service local stacks with volumes and healthchecks",
        vi: "Cấu hình multi-service stack với volume và healthcheck",
      },
      Mid: {
        requiredLevel: 3,
        en: "Optimize layer caching, image size, and reproducible CI builds",
        vi: "Tối ưu layer cache, kích thước image và build tái lập trong CI",
      },
      Senior: {
        requiredLevel: 4,
        en: "Implement multi-stage builds, non-root users, and production container hardening",
        vi: "Triển khai multi-stage build, non-root user và hardening container cho production",
      },
      Lead: {
        requiredLevel: 5,
        en: "Standardize org-wide base images, supply-chain signing, and runtime security policies",
        vi: "Chuẩn hóa base image toàn tổ chức, ký xác thực chuỗi cung ứng và chính sách bảo mật runtime",
      },
    },
  },
  {
    skill: "API Design",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Consume and implement simple REST endpoints with JSON payloads",
        vi: "Tích hợp và viết REST endpoint đơn giản với dữ liệu JSON",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Build RESTful routes with proper HTTP status codes and input validation",
        vi: "Xây dựng REST route đúng HTTP status code và validate dữ liệu đầu vào",
      },
      Junior: {
        requiredLevel: 2,
        en: "Implement pagination, filtering, and consistent error contracts",
        vi: "Triển khai phân trang, bộ lọc và cấu trúc lỗi nhất quán",
      },
      Mid: {
        requiredLevel: 3,
        en: "Design versioned APIs, rate limiting, and idempotent write endpoints",
        vi: "Thiết kế API có versioning, rate limiting và endpoint ghi bất biến (idempotent)",
      },
      Senior: {
        requiredLevel: 4,
        en: "Architect high-throughput REST/gRPC contracts, backward compatibility, and OpenAPI governance",
        vi: "Kiến trúc contract REST/gRPC thông lượng cao, tương thích ngược và chuẩn hóa OpenAPI",
      },
      Lead: {
        requiredLevel: 5,
        en: "Define cross-domain API standards, gateway federation, and platform SLA contracts",
        vi: "Định nghĩa chuẩn API liên hệ thống, gateway federation và cam kết SLA nền tảng",
      },
    },
  },
  {
    skill: "System Design",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Understand client-server flow and basic MVC/layered structure",
        vi: "Hiểu luồng client-server và cấu trúc phân tầng cơ bản",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Separate controller, service, and repository layers cleanly",
        vi: "Tách bạch rõ ràng các tầng controller, service và repository",
      },
      Junior: {
        requiredLevel: 2,
        en: "Apply basic caching and background jobs for slow operations",
        vi: "Áp dụng caching cơ bản và background job cho tác vụ chậm",
      },
      Mid: {
        requiredLevel: 3,
        en: "Design resilient services with queues, retries, and Redis caching",
        vi: "Thiết kế service chịu lỗi với queue, retry và Redis cache",
      },
      Senior: {
        requiredLevel: 4,
        en: "Architect distributed microservices, event-driven flows, circuit breakers, and observability",
        vi: "Kiến trúc microservices phân tán, luồng event-driven, circuit breaker và observability",
      },
      Lead: {
        requiredLevel: 5,
        en: "Lead multi-team system architecture, failure-domain isolation, and cost/latency trade-offs",
        vi: "Dẫn dắt kiến trúc đa nhóm, cô lập miền lỗi và cân bằng chi phí/độ trễ",
      },
    },
  },
  {
    skill: "Testing",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Verify endpoints manually and write simple unit assertions",
        vi: "Kiểm thử endpoint thủ công và viết unit test cơ bản",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Write unit tests for core business logic and edge cases",
        vi: "Viết unit test cho logic nghiệp vụ chính và các trường hợp biên",
      },
      Junior: {
        requiredLevel: 2,
        en: "Write API integration tests with mocked external dependencies",
        vi: "Viết integration test cho API có mock các dịch vụ bên ngoài",
      },
      Mid: {
        requiredLevel: 3,
        en: "Maintain high-signal test suites with DB fixtures and CI gates",
        vi: "Duy trì bộ test chất lượng cao với DB fixture và cổng kiểm tra CI",
      },
      Senior: {
        requiredLevel: 4,
        en: "Design contract tests, load/stress benchmarks, and chaos/failure-mode coverage",
        vi: "Thiết kế contract test, benchmark chịu tải và kiểm thử kịch bản lỗi",
      },
      Lead: {
        requiredLevel: 5,
        en: "Establish org-wide quality strategy, SLO-driven release gates, and reliability testing",
        vi: "Thiết lập chiến lược chất lượng toàn tổ chức và cổng phát hành theo SLO",
      },
    },
  },
];

const FRONTEND_TEMPLATES: SkillLevelTemplate[] = [
  {
    skill: "React",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Build functional components with props and useState",
        vi: "Xây dựng functional component với props và useState",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Manage forms, lists, and side effects cleanly with useEffect",
        vi: "Quản lý form, danh sách và side effect gọn gàng với useEffect",
      },
      Junior: {
        requiredLevel: 2,
        en: "Structure reusable hooks and handle loading/error states",
        vi: "Tổ chức custom hook tái sử dụng và xử lý trạng thái loading/error",
      },
      Mid: {
        requiredLevel: 3,
        en: "Optimize re-renders, context boundaries, and complex client state",
        vi: "Tối ưu re-render, phạm vi context và state phức tạp phía client",
      },
      Senior: {
        requiredLevel: 4,
        en: "Architect accessible component libraries, concurrent UI patterns, and state machines",
        vi: "Kiến trúc thư viện component chuẩn a11y, concurrent UI và state machine",
      },
      Lead: {
        requiredLevel: 5,
        en: "Define frontend architecture, micro-frontend boundaries, and cross-app design systems",
        vi: "Định hình kiến trúc frontend, ranh giới micro-frontend và design system đa ứng dụng",
      },
    },
  },
  {
    skill: "Next.js",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Create pages, layouts, and client navigation with Link",
        vi: "Tạo page, layout và điều hướng phía client bằng Link",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Use App Router Server/Client Components and basic Route Handlers",
        vi: "Sử dụng App Router Server/Client Component và Route Handler cơ bản",
      },
      Junior: {
        requiredLevel: 2,
        en: "Handle dynamic routes, metadata, and form submissions",
        vi: "Xử lý dynamic route, SEO metadata và submit form",
      },
      Mid: {
        requiredLevel: 3,
        en: "Configure SSR/ISR caching, streaming Suspense, and middleware",
        vi: "Cấu hình caching SSR/ISR, streaming Suspense và middleware",
      },
      Senior: {
        requiredLevel: 4,
        en: "Optimize Core Web Vitals (LCP/INP), bundle splitting, and edge/server rendering",
        vi: "Tối ưu Core Web Vitals (LCP/INP), tách bundle và chiến lược render edge/server",
      },
      Lead: {
        requiredLevel: 5,
        en: "Architect multi-zone Next.js platforms, CDN invalidation, and observability",
        vi: "Kiến trúc nền tảng Next.js multi-zone, vô hiệu hóa CDN và giám sát hiệu năng",
      },
    },
  },
  {
    skill: "TypeScript",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Annotate basic types, interfaces, and function parameters",
        vi: "Khai báo kiểu cơ bản, interface và tham số hàm",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Use union types, optional fields, and avoid any in new code",
        vi: "Sử dụng union type, thuộc tính tùy chọn và tránh dùng any",
      },
      Junior: {
        requiredLevel: 2,
        en: "Apply generics and utility types (Pick, Omit, Record) for API models",
        vi: "Áp dụng generic và utility type (Pick, Omit, Record) cho model API",
      },
      Mid: {
        requiredLevel: 3,
        en: "Enforce strict mode, discriminated unions, and runtime schema validation (Zod)",
        vi: "Bật strict mode, discriminated union và validate runtime với Zod",
      },
      Senior: {
        requiredLevel: 4,
        en: "Design end-to-end type-safe SDKs, conditional/mapped types, and strict contracts",
        vi: "Thiết kế SDK type-safe đầu-cuối, conditional/mapped type và contract chặt chẽ",
      },
      Lead: {
        requiredLevel: 5,
        en: "Govern monorepo TypeScript tooling, build performance, and shared type packages",
        vi: "Quản trị TypeScript trong monorepo, tối ưu tốc độ build và gói type dùng chung",
      },
    },
  },
  {
    skill: "Performance & Accessibility",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Use semantic HTML tags and alt attributes on images",
        vi: "Dùng thẻ HTML ngữ nghĩa và thuộc tính alt cho hình ảnh",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Ensure responsive layouts and keyboard focus on buttons/forms",
        vi: "Đảm bảo giao diện responsive và focus bàn phím cho nút/form",
      },
      Junior: {
        requiredLevel: 2,
        en: "Apply ARIA labels, contrast checks, and image optimization",
        vi: "Áp dụng nhãn ARIA, kiểm tra tương phản màu và tối ưu hình ảnh",
      },
      Mid: {
        requiredLevel: 3,
        en: "Audit Lighthouse metrics, lazy-load heavy modules, and meet WCAG AA",
        vi: "Đo kiểm Lighthouse, lazy-load module nặng và đạt chuẩn WCAG AA",
      },
      Senior: {
        requiredLevel: 4,
        en: "Profile main-thread bottlenecks, eliminate layout shifts, and enforce a11y in CI",
        vi: "Phân tích nghẽn main-thread, triệt tiêu CLS và kiểm tra a11y tự động trong CI",
      },
      Lead: {
        requiredLevel: 5,
        en: "Set performance budgets, RUM telemetry, and accessibility standards across teams",
        vi: "Thiết lập ngân sách hiệu năng, RUM telemetry và chuẩn a11y toàn tổ chức",
      },
    },
  },
];

const FULLSTACK_TEMPLATES: SkillLevelTemplate[] = [
  FRONTEND_TEMPLATES[2], // TypeScript
  FRONTEND_TEMPLATES[0], // React
  FRONTEND_TEMPLATES[1], // Next.js
  BACKEND_TEMPLATES[0], // PostgreSQL
  BACKEND_TEMPLATES[1], // Docker
  BACKEND_TEMPLATES[2], // API Design
];

const AI_ML_TEMPLATES: SkillLevelTemplate[] = [
  {
    skill: "Python",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Write clean Python scripts using lists, dicts, and virtual environments",
        vi: "Viết script Python sạch với list, dict và môi trường ảo",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Build modular Python packages with type hints and pandas/numpy basics",
        vi: "Viết module Python có type hint và thao tác cơ bản với pandas/numpy",
      },
      Junior: {
        requiredLevel: 2,
        en: "Develop async FastAPI services and structured data pipelines",
        vi: "Phát triển dịch vụ FastAPI bất đồng bộ và pipeline xử lý dữ liệu",
      },
      Mid: {
        requiredLevel: 3,
        en: "Optimize vectorized workloads, concurrency, and pytest suites",
        vi: "Tối ưu tính toán vector hóa, xử lý đồng thời và bộ test pytest",
      },
      Senior: {
        requiredLevel: 4,
        en: "Architect production ML/LLM services with strict latency, memory profiling, and observability",
        vi: "Kiến trúc dịch vụ ML/LLM production với kiểm soát độ trễ, bộ nhớ và observability",
      },
      Lead: {
        requiredLevel: 5,
        en: "Define AI platform SDKs, multi-service Python standards, and compute efficiency",
        vi: "Định nghĩa AI platform SDK, chuẩn Python đa dịch vụ và tối ưu tài nguyên tính toán",
      },
    },
  },
  {
    skill: "PyTorch",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Run inference with pre-trained models and understand tensors",
        vi: "Chạy suy luận với mô hình huấn luyện sẵn và hiểu tensor cơ bản",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Implement basic training loops, Datasets, and DataLoaders",
        vi: "Triển khai vòng lặp huấn luyện cơ bản, Dataset và DataLoader",
      },
      Junior: {
        requiredLevel: 2,
        en: "Fine-tune models and track loss/accuracy metrics",
        vi: "Fine-tune mô hình và theo dõi các chỉ số loss/accuracy",
      },
      Mid: {
        requiredLevel: 3,
        en: "Use mixed precision (AMP), LoRA/PEFT, and reproducible evaluation",
        vi: "Sử dụng mixed precision (AMP), LoRA/PEFT và đánh giá tái lập",
      },
      Senior: {
        requiredLevel: 4,
        en: "Scale distributed training (DDP/FSDP), quantization, and GPU throughput optimization",
        vi: "Mở rộng huấn luyện phân tán (DDP/FSDP), lượng tử hóa và tối ưu thông lượng GPU",
      },
      Lead: {
        requiredLevel: 5,
        en: "Architect custom model families, training infrastructure, and research-to-prod pipelines",
        vi: "Kiến trúc dòng mô hình riêng, hạ tầng huấn luyện và quy trình từ nghiên cứu ra production",
      },
    },
  },
  {
    skill: "AI",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Call LLM APIs and write clear, structured prompts",
        vi: "Gọi API LLM và viết prompt rõ ràng, có cấu trúc",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Build basic RAG flows with embeddings and structured JSON outputs",
        vi: "Xây dựng luồng RAG cơ bản với embedding và đầu ra JSON có cấu trúc",
      },
      Junior: {
        requiredLevel: 2,
        en: "Implement tool-calling, chunking strategies, and prompt fallbacks",
        vi: "Triển khai tool-calling, chiến lược chia đoạn và cơ chế fallback prompt",
      },
      Mid: {
        requiredLevel: 3,
        en: "Evaluate RAG quality, reduce hallucinations, and manage token/latency budgets",
        vi: "Đánh giá chất lượng RAG, giảm ảo giác và kiểm soát ngân sách token/độ trễ",
      },
      Senior: {
        requiredLevel: 4,
        en: "Architect multi-step agentic systems, eval harnesses, guardrails, and hybrid retrieval",
        vi: "Kiến trúc hệ thống agent đa bước, bộ eval tự động, guardrail và truy xuất lai",
      },
      Lead: {
        requiredLevel: 5,
        en: "Lead enterprise AI strategy, model routing/cost governance, and safety compliance",
        vi: "Dẫn dắt chiến lược AI doanh nghiệp, định tuyến mô hình, tối ưu chi phí và tuân thủ an toàn",
      },
    },
  },
  BACKEND_TEMPLATES[1], // Docker
  {
    skill: "MLOps",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Track experiments and version datasets/models in Git or storage",
        vi: "Theo dõi thí nghiệm và quản lý phiên bản dữ liệu/mô hình",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Package model inference in a reproducible API container",
        vi: "Đóng gói suy luận mô hình trong container API có thể tái lập",
      },
      Junior: {
        requiredLevel: 2,
        en: "Automate model evaluation and deployment checks in CI",
        vi: "Tự động hóa đánh giá mô hình và kiểm tra triển khai trong CI",
      },
      Mid: {
        requiredLevel: 3,
        en: "Manage model registries, drift monitoring, and GPU serving pipelines",
        vi: "Quản lý model registry, giám sát trôi dữ liệu (drift) và pipeline phục vụ GPU",
      },
      Senior: {
        requiredLevel: 4,
        en: "Architect scalable vLLM/Triton serving, canary rollouts, and automated retraining",
        vi: "Kiến trúc phục vụ vLLM/Triton mở rộng, triển khai canary và tái huấn luyện tự động",
      },
      Lead: {
        requiredLevel: 5,
        en: "Design org-wide AI/ML platform architecture, GPU FinOps, and governance",
        vi: "Thiết kế kiến trúc nền tảng AI/ML toàn tổ chức, GPU FinOps và quản trị",
      },
    },
  },
];

const DEVOPS_CLOUD_TEMPLATES: SkillLevelTemplate[] = [
  {
    skill: "Kubernetes",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Inspect pods, logs, and basic Deployment manifests with kubectl",
        vi: "Kiểm tra pod, log và manifest Deployment cơ bản bằng kubectl",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Deploy stateless services with Services, ConfigMaps, and Secrets",
        vi: "Triển khai service với Service, ConfigMap và Secret",
      },
      Junior: {
        requiredLevel: 2,
        en: "Configure liveness/readiness probes, Ingress, and resource limits",
        vi: "Cấu hình probe, Ingress và giới hạn tài nguyên CPU/RAM",
      },
      Mid: {
        requiredLevel: 3,
        en: "Manage Helm charts, HPA autoscaling, and zero-downtime rollouts",
        vi: "Quản lý Helm chart, autoscaling HPA và triển khai không gián đoạn",
      },
      Senior: {
        requiredLevel: 4,
        en: "Harden clusters with RBAC, network policies, node autoscaling, and multi-AZ resilience",
        vi: "Hardening cluster với RBAC, network policy, node autoscaling và chịu lỗi đa AZ",
      },
      Lead: {
        requiredLevel: 5,
        en: "Architect multi-cluster federation, custom operators, and platform-wide paved roads",
        vi: "Kiến trúc đa cluster, custom operator và nền tảng tự phục vụ cho đội ngũ kỹ sư",
      },
    },
  },
  {
    skill: "AWS",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Navigate S3, EC2, and IAM basics in sandbox environments",
        vi: "Sử dụng cơ bản S3, EC2 và IAM trong môi trường thử nghiệm",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Deploy apps to EC2/ECS/RDS with basic security groups",
        vi: "Triển khai ứng dụng lên EC2/ECS/RDS với security group cơ bản",
      },
      Junior: {
        requiredLevel: 2,
        en: "Configure VPC subnets, IAM roles, and CloudWatch alarms",
        vi: "Cấu hình subnet VPC, IAM role và cảnh báo CloudWatch",
      },
      Mid: {
        requiredLevel: 3,
        en: "Automate multi-tier AWS infra with Terraform and least-privilege IAM",
        vi: "Tự động hóa hạ tầng AWS đa tầng bằng Terraform và IAM tối thiểu quyền",
      },
      Senior: {
        requiredLevel: 4,
        en: "Design multi-region HA architectures, KMS encryption, and FinOps cost optimization",
        vi: "Thiết kế kiến trúc sẵn sàng cao đa vùng, mã hóa KMS và tối ưu chi phí FinOps",
      },
      Lead: {
        requiredLevel: 5,
        en: "Govern enterprise AWS Landing Zones, compliance guardrails, and disaster recovery",
        vi: "Quản trị AWS Landing Zone doanh nghiệp, tuân thủ bảo mật và phục hồi thảm họa",
      },
    },
  },
  BACKEND_TEMPLATES[1], // Docker
  {
    skill: "CI/CD",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Understand automated lint/test workflows on pull requests",
        vi: "Hiểu quy trình chạy lint/test tự động trên pull request",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Write GitHub Actions workflows to build and test applications",
        vi: "Viết workflow GitHub Actions để build và chạy test ứng dụng",
      },
      Junior: {
        requiredLevel: 2,
        en: "Configure staging deployments, artifact caching, and secret management",
        vi: "Cấu hình deploy staging, cache artifact và quản lý secret",
      },
      Mid: {
        requiredLevel: 3,
        en: "Build multi-environment pipelines with security scans and rollback hooks",
        vi: "Xây dựng pipeline đa môi trường có quét bảo mật và cơ chế rollback",
      },
      Senior: {
        requiredLevel: 4,
        en: "Implement GitOps (ArgoCD/Flux), canary/blue-green releases, and supply-chain attestation",
        vi: "Triển khai GitOps (ArgoCD/Flux), phát hành canary/blue-green và xác thực chuỗi cung ứng",
      },
      Lead: {
        requiredLevel: 5,
        en: "Standardize org-wide developer platforms, DORA metrics, and release governance",
        vi: "Chuẩn hóa nền tảng phát triển toàn tổ chức, chỉ số DORA và quản trị phát hành",
      },
    },
  },
  {
    skill: "Security & Observability",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Read application logs and avoid committing secrets to Git",
        vi: "Đọc log ứng dụng và không commit secret lên Git",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Use structured logging and basic health endpoints",
        vi: "Sử dụng structured logging và endpoint kiểm tra sức khỏe cơ bản",
      },
      Junior: {
        requiredLevel: 2,
        en: "Set up dashboards and alerts for CPU, memory, and 5xx errors",
        vi: "Thiết lập dashboard và cảnh báo CPU, RAM và lỗi 5xx",
      },
      Mid: {
        requiredLevel: 3,
        en: "Implement OpenTelemetry tracing, secret rotation, and vulnerability scanning",
        vi: "Triển khai tracing OpenTelemetry, xoay vòng secret và quét lỗ hổng",
      },
      Senior: {
        requiredLevel: 4,
        en: "Design SLO/SLI alerting, SIEM integration, and zero-trust service meshes",
        vi: "Thiết kế cảnh báo theo SLO/SLI, tích hợp SIEM và service mesh zero-trust",
      },
      Lead: {
        requiredLevel: 5,
        en: "Lead incident command, SOC2/ISO27001 readiness, and org-wide reliability culture",
        vi: "Dẫn dắt xử lý sự cố, chuẩn bị kiểm toán SOC2/ISO27001 và văn hóa tin cậy",
      },
    },
  },
];

const GENERAL_TEMPLATES: SkillLevelTemplate[] = [
  {
    skill: "Git & Collaboration",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Commit, push, and open pull requests on feature branches",
        vi: "Commit, push và tạo pull request trên nhánh tính năng",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Resolve merge conflicts and write clear PR descriptions",
        vi: "Xử lý xung đột merge và viết mô tả PR rõ ràng",
      },
      Junior: {
        requiredLevel: 2,
        en: "Participate in code reviews and maintain clean commit history",
        vi: "Tham gia review code và giữ lịch sử commit sạch sẽ",
      },
      Mid: {
        requiredLevel: 3,
        en: "Give constructive architectural reviews and coordinate cross-PR releases",
        vi: "Review code có chiều sâu kiến trúc và phối hợp phát hành đa PR",
      },
      Senior: {
        requiredLevel: 4,
        en: "Lead RFCs, unblock teammates, and enforce engineering quality standards",
        vi: "Chủ trì RFC, tháo gỡ vướng mắc cho nhóm và duy trì chuẩn mực kỹ thuật",
      },
      Lead: {
        requiredLevel: 5,
        en: "Shape engineering culture, technical roadmaps, and cross-team alignment",
        vi: "Định hình văn hóa kỹ thuật, lộ trình công nghệ và phối hợp liên nhóm",
      },
    },
  },
  BACKEND_TEMPLATES[3], // System Design
  BACKEND_TEMPLATES[4], // Testing
  {
    skill: "Debugging & Problem Solving",
    levels: {
      Intern: {
        requiredLevel: 1,
        en: "Reproduce bugs locally and inspect stack traces",
        vi: "Tái hiện lỗi trên máy cá nhân và đọc stack trace",
      },
      Fresher: {
        requiredLevel: 2,
        en: "Isolate root causes using logs, breakpoints, and network dev tools",
        vi: "Khoanh vùng nguyên nhân gốc bằng log, breakpoint và dev tools",
      },
      Junior: {
        requiredLevel: 2,
        en: "Debug async/race conditions and write regression tests for fixes",
        vi: "Gỡ lỗi bất đồng bộ/race condition và viết regression test sau khi sửa",
      },
      Mid: {
        requiredLevel: 3,
        en: "Diagnose production bottlenecks across API, database, and cache layers",
        vi: "Chẩn đoán nút thắt cổ chai production qua các tầng API, DB và cache",
      },
      Senior: {
        requiredLevel: 4,
        en: "Lead root-cause analyses (RCA) for complex distributed incidents",
        vi: "Chủ trì phân tích nguyên nhân gốc (RCA) cho sự cố phân tán phức tạp",
      },
      Lead: {
        requiredLevel: 5,
        en: "Eliminate systemic failure classes and institutionalize blameless postmortems",
        vi: "Loại bỏ các nhóm lỗi hệ thống và chuẩn hóa quy trình postmortem",
      },
    },
  },
];

const ROLE_CONFIGS: {
  roleFamily: RoleFamily;
  templates: SkillLevelTemplate[];
  summaries: Record<CareerLevel, string>;
}[] = [
  {
    roleFamily: "backend",
    templates: BACKEND_TEMPLATES,
    summaries: {
      Intern: "Foundational backend programming, basic SQL, and local container usage.",
      Fresher: "Clean layered REST APIs, relational schemas, and unit-tested business logic.",
      Junior: "Reliable CRUD services, integration testing, and multi-service Docker dev.",
      Mid: "Production SQL tuning, resilient async/caching patterns, and CI-gated quality.",
      Senior: "Distributed backend architecture, EXPLAIN ANALYZE mastery, and hardened containers.",
      Lead: "Multi-region data/API architecture, org-wide standards, and platform SLA ownership.",
    },
  },
  {
    roleFamily: "frontend",
    templates: FRONTEND_TEMPLATES,
    summaries: {
      Intern: "Core React components, basic TypeScript, and semantic HTML.",
      Fresher: "App Router pages, clean state/effects, and responsive accessible layouts.",
      Junior: "Reusable hooks, TypeScript generics, and WCAG/image optimization.",
      Mid: "Render optimization, SSR/ISR caching, strict TypeScript/Zod, and Lighthouse audits.",
      Senior: "Accessible UI architecture, Core Web Vitals mastery, and end-to-end type safety.",
      Lead: "Cross-app design systems, multi-zone platforms, and frontend performance governance.",
    },
  },
  {
    roleFamily: "fullstack",
    templates: FULLSTACK_TEMPLATES,
    summaries: {
      Intern: "End-to-end basics across React UI, simple APIs, and SQL queries.",
      Fresher: "TypeScript across Next.js UI and backend routes with normalized PostgreSQL.",
      Junior: "Full feature ownership with reusable UI, validated APIs, and Docker Compose.",
      Mid: "SSR/ISR optimization, SQL indexing, idempotent APIs, and strict TypeScript.",
      Senior: "Full-stack architecture, EXPLAIN ANALYZE tuning, Core Web Vitals, and hardened Docker.",
      Lead: "Platform-wide full-stack architecture, monorepo tooling, and multi-region scale.",
    },
  },
  {
    roleFamily: "ai-ml",
    templates: AI_ML_TEMPLATES,
    summaries: {
      Intern: "Python scripting, basic tensor inference, and structured LLM prompting.",
      Fresher: "Modular Python services, basic PyTorch training, and simple RAG flows.",
      Junior: "FastAPI inference services, fine-tuning, and tool-calling LLM workflows.",
      Mid: "RAG evaluation, AMP/LoRA training, model registries, and CI-verified ML services.",
      Senior: "Production agentic AI, distributed GPU training/vLLM serving, and eval harnesses.",
      Lead: "Enterprise AI architecture, GPU FinOps, model routing, and safety governance.",
    },
  },
  {
    roleFamily: "devops-cloud",
    templates: DEVOPS_CLOUD_TEMPLATES,
    summaries: {
      Intern: "Container basics, kubectl inspection, and basic cloud sandbox navigation.",
      Fresher: "Stateless Kubernetes deployments, basic AWS services, and CI build workflows.",
      Junior: "Probes/Ingress, VPC/IAM fundamentals, and staging CD pipelines.",
      Mid: "Helm/HPA, Terraform AWS automation, OpenTelemetry, and multi-env CI/CD.",
      Senior: "Hardened multi-AZ Kubernetes, GitOps, FinOps, and SLO-driven observability.",
      Lead: "Multi-cluster platform architecture, AWS Landing Zones, and org-wide DORA governance.",
    },
  },
  {
    roleFamily: "general",
    templates: GENERAL_TEMPLATES,
    summaries: {
      Intern: "Clean Git workflows, basic testing, and local bug reproduction.",
      Fresher: "Layered code structure, unit tests, and methodical debugging.",
      Junior: "Code reviews, integration testing, and async/edge-case debugging.",
      Mid: "Resilient service design, production bottleneck diagnosis, and architectural reviews.",
      Senior: "Distributed system design, load/contract testing, and leading RCAs.",
      Lead: "Org-wide technical strategy, reliability culture, and cross-team alignment.",
    },
  },
];

export const DEFAULT_SKILL_RUBRICS: readonly LoadedSkillRubric[] =
  ROLE_CONFIGS.flatMap((config) =>
    CAREER_LEVELS.map((level) => ({
      roleFamily: config.roleFamily,
      level,
      summary: config.summaries[level],
      criteria: buildCriteria(config.templates, level),
    })),
  );

function findInMemoryRubric(
  roleFamily: RoleFamily,
  level: CareerLevel,
): LoadedSkillRubric {
  const exact = DEFAULT_SKILL_RUBRICS.find(
    (r) => r.roleFamily === roleFamily && r.level === level,
  );
  if (exact) {
    return exact;
  }
  const general = DEFAULT_SKILL_RUBRICS.find(
    (r) => r.roleFamily === "general" && r.level === level,
  );
  if (general) {
    return general;
  }
  return DEFAULT_SKILL_RUBRICS[0];
}

/**
 * Loads the skill rubric for a (roleFamily, level) pair from PostgreSQL via Prisma,
 * falling back to `general` in DB, and finally to `DEFAULT_SKILL_RUBRICS` in-memory.
 */
export async function loadSkillRubric(
  roleFamily: RoleFamily,
  level: CareerLevel,
): Promise<LoadedSkillRubric> {
  try {
    const exact = await prisma.skillRubric.findUnique({
      where: { roleFamily_level: { roleFamily, level } },
    });
    if (exact) {
      const criteria = parseJson<RubricCriterion[]>(exact.criteriaJson, []);
      if (criteria.length > 0) {
        return {
          roleFamily,
          level,
          summary: exact.summary,
          criteria,
        };
      }
    }

    if (roleFamily !== "general") {
      const general = await prisma.skillRubric.findUnique({
        where: { roleFamily_level: { roleFamily: "general", level } },
      });
      if (general) {
        const criteria = parseJson<RubricCriterion[]>(general.criteriaJson, []);
        if (criteria.length > 0) {
          return {
            roleFamily: "general",
            level,
            summary: general.summary,
            criteria,
          };
        }
      }
    }
  } catch {
    // Fall back to in-memory rubric if DB is unavailable
  }

  return findInMemoryRubric(roleFamily, level);
}

/**
 * Returns the required 1..5 proficiency level for a skill from the rubric,
 * or falls back to the canonical level score (Intern:1, Fresher:2, Junior:2, Mid:3, Senior:4, Lead:5).
 */
export function getRubricRequiredLevel(
  rubric: LoadedSkillRubric | null | undefined,
  skill: string,
  fallbackLevel?: CareerLevel,
): number {
  const normalizedSkill = skill.trim().toLowerCase();
  if (rubric && normalizedSkill) {
    const match = rubric.criteria.find(
      (c) => c.skill.trim().toLowerCase() === normalizedSkill,
    );
    if (match) {
      return match.requiredLevel;
    }
  }

  const effectiveLevel = rubric?.level ?? fallbackLevel ?? "Mid";
  return LEVEL_DEFAULT_SCORE[effectiveLevel];
}

/**
 * Formats a loaded rubric into a concise, bilingual prompt section for LLM analysis.
 */
export function formatRubricForPrompt(
  rubric: LoadedSkillRubric,
  locale: "en" | "vi",
): string {
  const header =
    locale === "vi"
      ? `Chuẩn đánh giá (${rubric.roleFamily} / ${rubric.level}): ${rubric.summary}`
      : `Evaluation Rubric (${rubric.roleFamily} / ${rubric.level}): ${rubric.summary}`;

  const lines = rubric.criteria.map((c) => {
    const expectation = locale === "vi" ? c.expectationVi : c.expectationEn;
    return `- ${c.skill} (Level ${c.requiredLevel}/5): ${expectation}`;
  });

  return [header, ...lines].join("\n");
}
