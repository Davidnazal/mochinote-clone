import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {}

export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      className={twMerge(
        clsx('animate-pulse rounded-lg bg-surface-container-highest/60', className)
      )}
      {...props}
    />
  );
}

export function MetricCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="glass-card rounded-[22px] p-5 flex flex-col justify-between min-h-[148px]"
    >
      <div className="flex items-start justify-between gap-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="w-24 h-10 rounded-xl flex-shrink-0" />
      </div>

      <div className="flex items-end justify-between mt-3">
        <div>
          <Skeleton className="h-[30px] w-14 mb-1.5" />
          <Skeleton className="h-4 w-28" />
        </div>
        <Skeleton className="h-4 w-20" />
      </div>
    </div>
  );
}

export function MeetingRowSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="py-4 px-3 rounded-xl grid grid-cols-1 lg:grid-cols-12 gap-4 items-center lg:min-h-[76px]"
    >
      <div className="lg:col-span-5 flex items-start gap-3 min-w-0">
        <Skeleton className="w-1.5 h-9 rounded-full flex-shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <Skeleton className="h-5 sm:h-6 w-48 max-w-full" />
          <Skeleton className="h-4 w-full max-w-[300px] mt-0.5" />
        </div>
      </div>

      <div className="lg:col-span-3 flex flex-wrap items-center gap-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-5 w-14 rounded-full" />
      </div>

      <div className="lg:col-span-2 flex items-center gap-2">
        <Skeleton className="h-[26px] w-20 rounded-full" />
      </div>

      <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-2.5">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-4 w-7" />
          <Skeleton className="h-4 w-9" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-10 w-[78px] rounded-xl" />
          <Skeleton className="w-10 h-10 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function MeetingListSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, idx) => (
        <MeetingRowSkeleton key={idx} />
      ))}
    </>
  );
}
