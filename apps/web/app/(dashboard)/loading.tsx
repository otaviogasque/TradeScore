export default function DashboardLoading() {
  return (
    <div className="p-4 sm:p-6 space-y-6 animate-pulse">

      {/* Page header */}
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-44 bg-gray-200 rounded-md" />
          <div className="h-4 w-64 bg-gray-200 rounded-md" />
        </div>
        <div className="h-9 w-32 bg-gray-200 rounded-md hidden sm:block" />
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="bg-white rounded-xl border border-gray-100 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="h-4 w-24 bg-gray-200 rounded" />
              <div className="h-9 w-9 bg-gray-200 rounded-lg" />
            </div>
            <div className="h-7 w-28 bg-gray-200 rounded" />
            <div className="h-3 w-20 bg-gray-200 rounded" />
          </div>
        ))}
      </div>

      {/* Content card with table */}
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">

        {/* Card header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="h-5 w-36 bg-gray-200 rounded" />
          <div className="flex gap-2">
            <div className="h-8 w-24 bg-gray-200 rounded-md" />
            <div className="h-8 w-24 bg-gray-200 rounded-md" />
          </div>
        </div>

        {/* Table header row */}
        <div className="flex items-center gap-4 px-5 py-3 border-b border-gray-50 bg-gray-50/60">
          <div className="h-3 w-3 bg-gray-200 rounded" />
          <div className="h-3 flex-1 bg-gray-200 rounded" />
          <div className="h-3 w-24 bg-gray-200 rounded" />
          <div className="h-3 w-20 bg-gray-200 rounded hidden md:block" />
          <div className="h-3 w-16 bg-gray-200 rounded hidden lg:block" />
          <div className="h-3 w-16 bg-gray-200 rounded" />
        </div>

        {/* Table data rows */}
        <div className="divide-y divide-gray-50">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-4">
              <div className="h-4 w-4 bg-gray-200 rounded" />
              <div className="h-4 flex-1 bg-gray-200 rounded" />
              <div className="h-4 w-24 bg-gray-200 rounded" />
              <div className="h-4 w-20 bg-gray-200 rounded hidden md:block" />
              <div className="h-5 w-16 bg-gray-200 rounded-full hidden lg:block" />
              <div className="h-4 w-16 bg-gray-200 rounded" />
            </div>
          ))}
        </div>

      </div>

    </div>
  );
}
