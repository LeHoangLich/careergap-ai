export default function CareerGapLoading() {
  return (
    <div className="min-h-screen bg-surface pb-20">
      <section className="border-b border-brand-800 bg-brand-700 py-10 text-white sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="h-5 w-56 animate-pulse rounded-full bg-white/15" />
          <div className="mt-3 h-9 w-80 animate-pulse rounded-lg bg-white/20 sm:w-[28rem]" />
          <div className="mt-2.5 h-4 w-full max-w-2xl animate-pulse rounded-md bg-white/15" />
        </div>
      </section>

      <div className="mx-auto mt-8 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-line bg-card p-6 shadow-2xs">
              <div className="h-5 w-44 animate-pulse rounded bg-chip" />
              <div className="mt-4 h-10 w-full animate-pulse rounded-xl bg-chip" />
              <div className="mt-4 h-24 w-full animate-pulse rounded-xl bg-chip" />
            </div>
            <div className="rounded-2xl border border-line bg-card p-6 shadow-2xs">
              <div className="h-5 w-40 animate-pulse rounded bg-chip" />
              <div className="mt-4 h-32 w-full animate-pulse rounded-xl bg-chip" />
            </div>
          </div>

          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-line bg-card p-6 shadow-2xs">
              <div className="h-6 w-52 animate-pulse rounded bg-chip" />
              <div className="mt-6 flex items-center gap-6">
                <div className="h-32 w-32 shrink-0 animate-pulse rounded-full bg-chip" />
                <div className="flex-1 space-y-3">
                  <div className="h-4 w-full animate-pulse rounded bg-chip" />
                  <div className="h-4 w-5/6 animate-pulse rounded bg-chip" />
                  <div className="h-4 w-2/3 animate-pulse rounded bg-chip" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
