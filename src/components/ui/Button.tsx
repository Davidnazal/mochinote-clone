import React from 'react';
import { Loader2 } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      leftIcon,
      rightIcon,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-medium transition-colors select-none rounded-md min-h-[44px] min-w-[44px] px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none active:scale-[0.98]';

    const variants = {
      primary: 'bg-accent text-white hover:bg-accent-hover shadow-warm-sm',
      secondary: 'bg-card text-primary border border-border hover:bg-card-hover shadow-warm-sm',
      outline: 'bg-transparent border border-border text-primary hover:bg-card hover:border-secondary',
      ghost: 'bg-transparent text-secondary hover:text-primary hover:bg-card-hover',
      danger: 'bg-red-600 text-white hover:bg-red-700 shadow-warm-sm focus-visible:ring-red-500',
    };

    const sizes = {
      sm: 'text-xs px-3 py-1.5 min-h-[38px] rounded-sm',
      md: 'text-sm px-4 py-2 min-h-[44px] rounded-md',
      lg: 'text-base px-6 py-3 min-h-[48px] rounded-lg',
    };

    return (
      <button
        ref={ref}
        className={twMerge(clsx(baseStyles, variants[variant], sizes[size], className))}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 mr-2 animate-spin text-current" aria-hidden="true" />
        ) : leftIcon ? (
          <span className="mr-2 inline-flex items-center" aria-hidden="true">{leftIcon}</span>
        ) : null}
        <span>{children}</span>
        {!isLoading && rightIcon && (
          <span className="ml-2 inline-flex items-center" aria-hidden="true">{rightIcon}</span>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
