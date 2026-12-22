import { Skeleton } from "@/components/ui/skeleton";

/** Used only for authenticated navigation; matches the sidebar and overview. */
export function DashboardSkeleton() {
  return (
    <div className="app-shell min-h-dvh" aria-busy="true" role="status">
      <span className="sr-only">Loading your tracker…</span>
      <aside aria-hidden="true" className="sign-rail fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-2 px-3 py-5 lg:flex">
        <Skeleton className="mb-4 h-9 w-full bg-sidebar-accent" />
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full bg-sidebar-accent" />
        ))}
      </aside>
      <div className="min-w-0 lg:pl-60" aria-hidden="true">
        <div className="flex h-16 items-center border-b bg-card px-4 sm:px-6 xl:px-8">
          <Skeleton className="h-6 w-40" />
        </div>
        <div className="mx-auto max-w-[1280px] space-y-6 px-4 pt-6 pb-28 sm:px-6 sm:pt-8 xl:px-8">
          <div className="space-y-3">
            <Skeleton className="h-10 w-44" />
            <Skeleton className="h-5 w-64 max-w-full" />
          </div>
          <Skeleton className="h-32 w-full rounded-lg sm:h-11" />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div className="sign-board space-y-5 p-5 sm:p-8">
              <Skeleton className="h-6 w-64 max-w-full bg-white/15" />
              <Skeleton className="h-16 w-80 max-w-full bg-white/15" />
              <Skeleton className="h-6 w-56 max-w-full bg-white/15" />
            </div>
            <div className="dashboard-panel space-y-5 p-5 sm:p-6">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
            </div>
          </div>
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
