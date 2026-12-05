export default function Loading() {
  return (
    <div className="min-h-screen bg-surface pb-16">
      <section className="border-b border-brand-800 bg-brand-700 py-10 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="h-5 w-40 animate-pulse rounded-full bg-white/15" />
          <div className="mt-3 h-8 w-72 animate-pulse rounded-lg bg-white/20 sm:w-96" />
          <div className="mt-2.5 h-4 w-full max-w-xl animate-pulse rounded-md bg-white/15" />
        </div>
      </section>

      <div className="mx-auto mt-8 max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-line bg-card p-5 shadow-2xs"
            >
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 animate-pulse rounded-xl bg-chip" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-chip" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-chip" />
                </div>
              </div>
              <div className="mt-4 space-y-2">
                <div className="h-3 w-full animate-pulse rounded bg-chip" />
                <div className="h-3 w-5/6 animate-pulse rounded bg-chip" />
              </div>
              <div className="mt-4 flex gap-2">
                <div className="h-6 w-16 animate-pulse rounded-md bg-chip" />
                <div className="h-6 w-20 animate-pulse rounded-md bg-chip" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
