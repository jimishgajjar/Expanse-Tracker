import { Skeleton } from "@/components/ui/skeleton";

/** Used only for authenticated navigation; matches the slim menu and the Overview. */
export function DashboardSkeleton() {
  return (
    <div className="app-shell min-h-dvh" aria-busy="true" role="status">
      <span className="sr-only">Loading your tracker…</span>
      <aside aria-hidden="true" className="nav-rail pointer-events-none fixed inset-y-0 left-0 z-30 hidden flex-col gap-2 px-3 py-4 lg:flex">
        {Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-10 w-full rounded-xl" />)}
      </aside>
      <div className="rail-offset" aria-hidden="true">
        <div className="mx-auto max-w-[1320px] space-y-4 px-4 pt-5 pb-28 sm:space-y-5 sm:px-6 xl:px-8">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-9 w-44" />
          <Skeleton className="h-10 w-full rounded-full sm:w-96" />
          <div className="grid gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <Skeleton className="h-80 w-full rounded-3xl" />
            <div className="grid grid-cols-3 gap-2 sm:gap-4 xl:grid-cols-1">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 w-full rounded-[20px] xl:h-full" />)}
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-72 w-full rounded-[20px]" />
            <Skeleton className="h-72 w-full rounded-[20px]" />
          </div>
        </div>
      </div>
    </div>
  );
}
