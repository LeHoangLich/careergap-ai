export type Locale = "en" | "vi";

export const LOCALE_COOKIE = "vi_locale";
export const AUTH_COOKIE = "cg_demo_user";
export const ANON_SESSION_COOKIE = "cg_anon_session";
export const HIDE_BANNER_COOKIE = "hide_announcement_banner";

export function parseLocaleCookie(cookieValue?: string | null): Locale {
  if (cookieValue === "true" || cookieValue === "vi") {
    return "vi";
  }
  return "en";
}

export interface Dictionary {
  nav: {
    jobs: string;
    careerGap: string;
    companies: string;
    blog: string;
    signIn: string;
    signOut: string;
    demoLogin: string;
  };
  hero: {
    headlineSuffix: string;
    subtitle: string;
    searchPlaceholder: string;
    allCities: string;
    searchBtn: string;
    trendingLabel: string;
  };
  sections: {
    quickActions: string;
    topEmployers: string;
    featuredArticles: string;
    expertiseTitle: string;
    viewAllJobs: string;
    viewCompany: string;
    analyzeGapCta: string;
  };
  careerGap: {
    title: string;
    subtitle: string;
    uploadCvLabel: string;
    pasteCvPlaceholder: string;
    currentSkillsLabel: string;
    targetJobLabel: string;
    analyzeBtn: string;
    matchScore: string;
    matchedSkills: string;
    missingSkills: string;
    weakSkills: string;
    roadmapTitle: string;
    historyTitle: string;
  };
  feedback: {
    tabLabel: string;
    modalTitle: string;
    submitBtn: string;
    thankYou: string;
  };
  auth: {
    signInTab: string;
    registerTab: string;
    roleLabel: string;
    candidateRole: string;
    recruiterRole: string;
    companyLabel: string;
    selectCompanyPlaceholder: string;
    nameLabel: string;
    namePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    signInBtn: string;
    registerBtn: string;
    demoBtn: string;
    demoRecruiterBtn: string;
    orDivider: string;
    noAccount: string;
    hasAccount: string;
    genericError: string;
    closeLabel: string;
  };
}

export const dictionary: Record<Locale, Dictionary> = {
  en: {
    nav: {
      jobs: "IT Jobs",
      careerGap: "Career Gap AI",
      companies: "Top Companies",
      blog: "Blog",
      signIn: "Sign In",
      signOut: "Sign Out",
      demoLogin: "Demo Candidate",
    },
    hero: {
      headlineSuffix: "IT Jobs for Top Developers",
      subtitle:
        "Discover top tech opportunities in Vietnam and close your skill gaps with AI-powered learning roadmaps.",
      searchPlaceholder: "Enter skill (Java, React, C#), job title, company...",
      allCities: "All Cities",
      searchBtn: "Search",
      trendingLabel: "Trending now:",
    },
    sections: {
      quickActions: "Career Tools & Quick Actions",
      topEmployers: "Top Employers",
      featuredArticles: "Featured Articles",
      expertiseTitle: "IT Jobs by Expertise",
      viewAllJobs: "View all jobs",
      viewCompany: "View company",
      analyzeGapCta: "Analyze My Career Gap",
    },
    careerGap: {
      title: "AI Career Gap Studio",
      subtitle:
        "Compare your CV and skills against real IT job requirements to get a personalized learning roadmap.",
      uploadCvLabel: "Upload CV (.txt, .md, .pdf)",
      pasteCvPlaceholder:
        "Paste your CV summary, work experience, and technical projects here...",
      currentSkillsLabel: "Your Current Skills",
      targetJobLabel: "Target IT Job or Role",
      analyzeBtn: "Analyze Career Gap",
      matchScore: "Match Score",
      matchedSkills: "Matched Skills",
      missingSkills: "Missing Skills",
      weakSkills: "Skills to Strengthen",
      roadmapTitle: "Personalized Learning Roadmap",
      historyTitle: "Recent Analyses",
    },
    feedback: {
      tabLabel: "Feedback",
      modalTitle: "Share Your Feedback",
      submitBtn: "Send Feedback",
      thankYou: "Thank you for helping improve CareerGap AI!",
    },
    auth: {
      signInTab: "Sign In",
      registerTab: "Create Account",
      roleLabel: "Account Role",
      candidateRole: "Candidate",
      recruiterRole: "Recruiter",
      companyLabel: "Company",
      selectCompanyPlaceholder: "Select your company...",
      nameLabel: "Full Name",
      namePlaceholder: "Nguyen Minh Khoa",
      emailLabel: "Email",
      emailPlaceholder: "you@example.com",
      passwordLabel: "Password",
      passwordPlaceholder: "At least 8 characters",
      signInBtn: "Sign In",
      registerBtn: "Create Account",
      demoBtn: "1-Click Demo Candidate",
      demoRecruiterBtn: "Demo Recruiter (Sandbox)",
      orDivider: "or",
      noAccount: "New to CareerGap AI?",
      hasAccount: "Already have an account?",
      genericError: "Authentication failed. Please check your details and try again.",
      closeLabel: "Close authentication dialog",
    },
  },
  vi: {
    nav: {
      jobs: "Việc làm IT",
      careerGap: "Phân tích Kỹ năng AI",
      companies: "Công ty Hàng đầu",
      blog: "Cẩm nang IT",
      signIn: "Đăng nhập",
      signOut: "Đăng xuất",
      demoLogin: "Ứng viên Demo",
    },
    hero: {
      headlineSuffix: "Việc làm IT Chất dành cho Developer",
      subtitle:
        "Khám phá cơ hội việc làm công nghệ hàng đầu và thu hẹp khoảng cách kỹ năng cùng lộ trình học tập từ AI.",
      searchPlaceholder: "Nhập kỹ năng (Java, React, C#), chức danh, công ty...",
      allCities: "Tất cả thành phố",
      searchBtn: "Tìm kiếm",
      trendingLabel: "Xu hướng:",
    },
    sections: {
      quickActions: "Công cụ Sự nghiệp & Truy cập nhanh",
      topEmployers: "Nhà tuyển dụng Hàng đầu",
      featuredArticles: "Bài viết Nổi bật",
      expertiseTitle: "Việc làm IT theo Chuyên môn",
      viewAllJobs: "Xem tất cả việc làm",
      viewCompany: "Xem công ty",
      analyzeGapCta: "Phân tích Khoảng cách Kỹ năng",
    },
    careerGap: {
      title: "AI Career Gap Studio",
      subtitle:
        "Đối chiếu CV và kỹ năng hiện tại với yêu cầu tuyển dụng thực tế để nhận lộ trình nâng cấp kỹ năng cá nhân hóa.",
      uploadCvLabel: "Tải lên CV (.txt, .md, .pdf)",
      pasteCvPlaceholder:
        "Dán tóm tắt CV, kinh nghiệm làm việc và các dự án kỹ thuật của bạn tại đây...",
      currentSkillsLabel: "Kỹ năng Hiện tại",
      targetJobLabel: "Công việc hoặc Vị trí Mục tiêu",
      analyzeBtn: "Phân tích Khoảng cách Kỹ năng",
      matchScore: "Độ phù hợp",
      matchedSkills: "Kỹ năng Đáp ứng",
      missingSkills: "Kỹ năng Còn thiếu",
      weakSkills: "Kỹ năng Cần củng cố",
      roadmapTitle: "Lộ trình Học tập Cá nhân hóa",
      historyTitle: "Lịch sử Phân tích",
    },
    feedback: {
      tabLabel: "Góp ý",
      modalTitle: "Gửi Góp ý của Bạn",
      submitBtn: "Gửi góp ý",
      thankYou: "Cảm ơn bạn đã đóng góp giúp hoàn thiện CareerGap AI!",
    },
    auth: {
      signInTab: "Đăng nhập",
      registerTab: "Đăng ký",
      roleLabel: "Vai trò tài khoản",
      candidateRole: "Ứng viên",
      recruiterRole: "Nhà tuyển dụng",
      companyLabel: "Công ty",
      selectCompanyPlaceholder: "Chọn công ty của bạn...",
      nameLabel: "Họ và tên",
      namePlaceholder: "Nguyễn Minh Khoa",
      emailLabel: "Email",
      emailPlaceholder: "ban@example.com",
      passwordLabel: "Mật khẩu",
      passwordPlaceholder: "Tối thiểu 8 ký tự",
      signInBtn: "Đăng nhập",
      registerBtn: "Tạo tài khoản",
      demoBtn: "Dùng thử 1 chạm (Ứng viên Demo)",
      demoRecruiterBtn: "Demo Nhà tuyển dụng (Sandbox)",
      orDivider: "hoặc",
      noAccount: "Chưa có tài khoản?",
      hasAccount: "Đã có tài khoản?",
      genericError: "Xác thực thất bại. Vui lòng kiểm tra thông tin và thử lại.",
      closeLabel: "Đóng hộp thoại đăng nhập",
    },
  },
};
