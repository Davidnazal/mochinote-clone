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
    <div className="bg-surface-container rounded-xl p-space-lg border border-surface-container-highest/40 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-10 w-10 rounded-xl" />
      </div>
      <Skeleton className="h-10 w-16" />
      <Skeleton className="h-3.5 w-36" />
    </div>
  );
}
