"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  FileUp,
  MailWarning,
  ShieldCheck,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

export interface OnboardingCompany {
  id: string;
  name: string;
  taxCode: string | null;
  city: string;
  verificationStatus: string;
  rejectionReason: string | null;
}

export interface OnboardingVerification {
  id: string;
  documentName: string;
  status: string;
  createdAt: string;
}

export interface OnboardingJoinRequest {
  id: string;
  status: string;
  companyName: string;
}

interface RecruiterOnboardingClientProps {
  accountStatus: "registered" | "email_verified" | "active" | "suspended";
  initialCompany: OnboardingCompany | null;
  initialVerification: OnboardingVerification | null;
  initialJoinRequest: OnboardingJoinRequest | null;
}

const CITIES = ["Ho Chi Minh", "Ha Noi", "Da Nang", "Remote"] as const;
const COMPANY_SIZES = [
  "1-10",
  "10-50",
  "50-150",
  "150-500",
  "500+",
] as const;

export function RecruiterOnboardingClient({
  accountStatus,
  initialCompany,
  initialVerification,
  initialJoinRequest,
}: RecruiterOnboardingClientProps) {
  const { locale } = useLanguage();
  const isVi = locale === "vi";

  const [company, setCompany] = useState<OnboardingCompany | null>(
    initialCompany,
  );
  const [verification, setVerification] =
    useState<OnboardingVerification | null>(initialVerification);
  const [joinRequest, setJoinRequest] = useState<OnboardingJoinRequest | null>(
    initialJoinRequest,
  );

  // Company declaration form state
  const [name, setName] = useState("");
  const [taxCode, setTaxCode] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState<(typeof CITIES)[number]>("Ho Chi Minh");
  const [companySize, setCompanySize] = useState<string>("50-150");
  const [website, setWebsite] = useState("");
  const [representativeName, setRepresentativeName] = useState("");
  const [industry, setIndustry] = useState("Software & Technology");

  // Document upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (accountStatus === "registered") {
    return (
      <div className="rounded-2xl border border-line bg-card p-8 text-center shadow-2xs">
        <MailWarning className="mx-auto h-10 w-10 text-amber-600" />
        <h2 className="mt-3 text-lg font-bold text-ink">
          {isVi ? "Vui lòng xác thực email trước" : "Verify your email first"}
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
          {isVi
            ? "Tài khoản nhà tuyển dụng của bạn đang chờ xác thực email. Vui lòng kiểm tra hộp thư và nhấn vào liên kết xác thực trước khi khai báo công ty."
            : "Your recruiter account is currently pending email verification. Please check your inbox and click the verification link before declaring your company."}
        </p>
      </div>
    );
  }

  if (accountStatus === "suspended") {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-ink">
          {isVi ? "Tài khoản đã bị đình chỉ" : "Account suspended"}
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
          {isVi
            ? "Tài khoản nhà tuyển dụng của bạn đã bị đình chỉ. Vui lòng liên hệ bộ phận hỗ trợ nếu bạn cho rằng đây là nhầm lẫn."
            : "Your recruiter account has been suspended. Contact support if you believe this is a mistake."}
        </p>
      </div>
    );
  }

  async function handleCompanySubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/recruiter/onboarding/company", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          taxCode,
          address,
          city,
          companySize,
          website,
          representativeName,
          industry,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        mode?: "company_created" | "join_request_created";
        company?: OnboardingCompany & { name: string };
        joinRequest?: { id: string; status: string };
      };

      if (!res.ok) {
        setError(
          json.error ??
            (isVi
              ? "Không thể gửi thông tin công ty."
              : "Could not submit company details."),
        );
        return;
      }

      if (json.mode === "join_request_created" && json.joinRequest && json.company) {
        setJoinRequest({
          id: json.joinRequest.id,
          status: json.joinRequest.status,
          companyName: json.company.name,
        });
      } else if (json.mode === "company_created" && json.company) {
        setCompany({
          id: json.company.id,
          name: json.company.name,
          taxCode: json.company.taxCode ?? null,
          city: json.company.city,
          verificationStatus: json.company.verificationStatus,
          rejectionReason: json.company.rejectionReason ?? null,
        });
      }
    } catch {
      setError(
        isVi
          ? "Lỗi kết nối khi gửi thông tin công ty."
          : "Network error while submitting company details.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDocumentSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedFile) {
      setError(
        isVi
          ? "Vui lòng chọn tệp PDF, PNG, JPG hoặc WebP."
          : "Please select a PDF, PNG, JPG, or WebP file.",
      );
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const res = await fetch("/api/recruiter/onboarding/document", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        error?: string;
        verificationRequest?: OnboardingVerification;
      };

      if (!res.ok) {
        setError(
          json.error ??
            (isVi
              ? "Không thể tải lên giấy phép kinh doanh."
              : "Could not upload business license."),
        );
        return;
      }

      if (json.verificationRequest) {
        setVerification(json.verificationRequest);
      }
      setCompany((prev) =>
        prev
          ? { ...prev, verificationStatus: "pending_review", rejectionReason: null }
          : prev,
      );
      setSelectedFile(null);
    } catch {
      setError(
        isVi
          ? "Lỗi kết nối khi tải lên tài liệu."
          : "Network error while uploading document.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Case 1: No company yet, and has a pending join request
  if (!company && joinRequest && joinRequest.status === "pending") {
    return (
      <div className="rounded-2xl border border-line bg-card p-8 text-center shadow-2xs">
        <Clock className="mx-auto h-10 w-10 text-brand-700" />
        <h2 className="mt-3 text-lg font-bold text-ink">
          {isVi
            ? "Đang chờ chủ doanh nghiệp phê duyệt"
            : "Waiting for company owner approval"}
        </h2>
        <p className="mx-auto mt-1.5 max-w-lg text-sm text-muted">
          {isVi ? (
            <>
              Doanh nghiệp có mã số thuế này (<strong>{joinRequest.companyName}</strong>)
              đã tồn tại trên CareerGap AI. Chúng tôi đã gửi yêu cầu tham gia tới
              chủ sở hữu công ty. Sau khi được duyệt, bạn sẽ có toàn quyền truy cập
              Cổng Nhà tuyển dụng.
            </>
          ) : (
            <>
              A company with this tax code (<strong>{joinRequest.companyName}</strong>)
              already exists on CareerGap AI. We sent a join request to the company
              owner. Once approved, you will get full access to the Recruiter
              Portal.
            </>
          )}
        </p>
      </div>
    );
  }

  // Case 2: No company yet -> Company Declaration form
  if (!company) {
    return (
      <form
        onSubmit={handleCompanySubmit}
        className="rounded-2xl border border-line bg-card p-6 shadow-2xs sm:p-8"
      >
        <div className="flex items-center gap-2.5 border-b border-line pb-4">
          <Building2 className="h-5 w-5 text-brand-700" />
          <div>
            <h2 className="text-lg font-bold text-ink">
              {isVi
                ? "Bước 1: Khai báo Thông tin Công ty"
                : "Step 1: Declare Your Company"}
            </h2>
            <p className="text-xs text-muted">
              {isVi
                ? "Nhập thông tin đăng ký doanh nghiệp chính thức. Nếu mã số thuế đã được đăng ký, hệ thống sẽ gửi thông báo cho chủ sở hữu hiện tại."
                : "Enter your official business registration details. If your tax code is already registered, we will notify the existing owner."}
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-ink">
              {isVi ? "Tên Công ty *" : "Company Name *"}
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acme Tech Vietnam JSC"
              className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink">
              {isVi ? "Mã số thuế (MST) *" : "Tax Code (MST) *"}
            </label>
            <input
              type="text"
              required
              pattern="\d{10}(-\d{3})?"
              value={taxCode}
              onChange={(e) => setTaxCode(e.target.value)}
              placeholder={
                isVi ? "0123456789 hoặc 0123456789-001" : "0123456789 or 0123456789-001"
              }
              className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink">
              {isVi ? "Địa chỉ đăng ký *" : "Registered Address *"}
            </label>
            <input
              type="text"
              required
              minLength={5}
              maxLength={250}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="123 Nguyen Hue, District 1, Ho Chi Minh City"
              className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink">
              {isVi ? "Thành phố *" : "City *"}
            </label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value as (typeof CITIES)[number])}
              className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink">
              {isVi ? "Quy mô công ty *" : "Company Size *"}
            </label>
            <select
              value={companySize}
              onChange={(e) => setCompanySize(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
            >
              {COMPANY_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s} {isVi ? "nhân sự" : "employees"}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink">
              {isVi ? "Người đại diện pháp luật *" : "Legal Representative Name *"}
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={representativeName}
              onChange={(e) => setRepresentativeName(e.target.value)}
              placeholder="Nguyen Van A"
              className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink">
              {isVi ? "Website (tùy chọn)" : "Website (optional)"}
            </label>
            <input
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://company.com"
              className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink">
              {isVi ? "Lĩnh vực" : "Industry"}
            </label>
            <input
              type="text"
              minLength={2}
              maxLength={80}
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60"
          >
            {submitting
              ? isVi
                ? "Đang gửi..."
                : "Submitting..."
              : isVi
                ? "Tiếp tục xác minh"
                : "Continue to Verification"}
          </button>
        </div>
      </form>
    );
  }

  // Case 3: Company verified
  if (company.verificationStatus === "verified") {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-card p-8 text-center shadow-2xs">
        <ShieldCheck className="mx-auto h-11 w-11 text-emerald-600" />
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {isVi ? "Nhà tuyển dụng đã xác minh" : "Verified Employer"}
        </div>
        <h2 className="mt-3 text-xl font-bold text-ink">{company.name}</h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
          {isVi
            ? "Công ty của bạn đã được xác minh. Bạn có thể đăng tin tuyển dụng IT và xem xét ứng viên được AI xếp hạng trong Cổng Nhà tuyển dụng."
            : "Your company is verified. You can publish IT job postings and review AI-ranked candidates in the Recruiter Portal."}
        </p>
        <div className="mt-6">
          <Link
            href="/recruiter"
            className="inline-flex rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-800"
          >
            {isVi ? "Đi tới Cổng Nhà tuyển dụng" : "Go to Recruiter Portal"}
          </Link>
        </div>
      </div>
    );
  }

  // Case 4: Company pending_review
  if (company.verificationStatus === "pending_review") {
    return (
      <div className="rounded-2xl border border-line bg-card p-8 text-center shadow-2xs">
        <Clock className="mx-auto h-10 w-10 text-brand-700" />
        <h2 className="mt-3 text-lg font-bold text-ink">
          {isVi
            ? "Giấy phép kinh doanh đang được xét duyệt"
            : "Business License Under Review"}
        </h2>
        <p className="mx-auto mt-1.5 max-w-lg text-sm text-muted">
          {isVi ? (
            <>
              Chúng tôi đã nhận được tài liệu xác minh cho{" "}
              <strong>{company.name}</strong>
              {verification ? ` (${verification.documentName})` : ""}. Thời gian
              xét duyệt dự kiến: <strong>1–2 ngày làm việc</strong>.
            </>
          ) : (
            <>
              We received your verification document for{" "}
              <strong>{company.name}</strong>
              {verification ? ` (${verification.documentName})` : ""}. Estimated
              review time: <strong>1–2 business days</strong>.
            </>
          )}
        </p>
        <p className="mx-auto mt-2 max-w-lg text-xs text-muted">
          {isVi
            ? "Trong lúc chờ duyệt, bạn vẫn có thể soạn sẵn bản nháp tin tuyển dụng trong Cổng Nhà tuyển dụng."
            : "While waiting, you can already draft your job postings in the Recruiter Portal."}
        </p>
        <div className="mt-6">
          <Link
            href="/recruiter"
            className="inline-flex rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-800"
          >
            {isVi
              ? "Soạn tin nháp trong Cổng Nhà tuyển dụng"
              : "Draft Jobs in Recruiter Portal"}
          </Link>
        </div>
      </div>
    );
  }

  // Case 5: Company unverified or rejected -> Business License upload form
  return (
    <form
      onSubmit={handleDocumentSubmit}
      className="rounded-2xl border border-line bg-card p-6 shadow-2xs sm:p-8"
    >
      <div className="flex items-center gap-2.5 border-b border-line pb-4">
        <FileUp className="h-5 w-5 text-brand-700" />
        <div>
          <h2 className="text-lg font-bold text-ink">
            {isVi
              ? `Bước 2: Tải lên Giấy phép Kinh doanh (${company.name})`
              : `Step 2: Upload Business License (${company.name})`}
          </h2>
          <p className="text-xs text-muted">
            {isVi
              ? "Tải lên Giấy chứng nhận đăng ký doanh nghiệp (GPKD) định dạng PDF, PNG, JPG hoặc WebP (tối đa 5 MB)."
              : "Upload your Enterprise Registration Certificate (GPKD) in PDF, PNG, JPG, or WebP format (max 5 MB)."}
          </p>
        </div>
      </div>

      {company.verificationStatus === "rejected" && company.rejectionReason && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <strong>
            {isVi ? "Hồ sơ trước bị từ chối:" : "Previous submission rejected:"}
          </strong>{" "}
          {company.rejectionReason}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="mt-5">
        <label className="block text-xs font-semibold text-ink">
          {isVi ? "Tài liệu Giấy phép Kinh doanh *" : "Business License Document *"}
        </label>
        <input
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
          onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
          className="mt-2 block w-full rounded-xl border border-dashed border-line bg-surface px-4 py-4 text-sm text-muted file:mr-4 file:rounded-lg file:border-0 file:bg-brand-700 file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-brand-800"
        />
      </div>

      <div className="mt-6 flex items-center justify-between">
        <Link
          href="/recruiter"
          className="text-xs font-semibold text-muted hover:text-ink"
        >
          {isVi ? "Quay lại Cổng Nhà tuyển dụng" : "Back to Recruiter Portal"}
        </Link>
        <button
          type="submit"
          disabled={submitting || !selectedFile}
          className="rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60"
        >
          {submitting
            ? isVi
              ? "Đang tải lên..."
              : "Uploading..."
            : isVi
              ? "Gửi xác minh"
              : "Submit for Verification"}
        </button>
      </div>
    </form>
  );
}
