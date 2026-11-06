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
      'inline-flex items-center justify-center font-body-semibold transition-all select-none rounded-xl min-h-[44px] min-w-[44px] px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none active:scale-[0.98]';

    const variants = {
      primary: 'bg-primary text-on-primary hover:opacity-95 shadow-[0_0_24px_rgba(192,193,255,0.35)] hover:shadow-[0_0_32px_rgba(192,193,255,0.55)]',
      secondary: 'bg-surface-container-high text-on-surface hover:bg-surface-bright shadow-sm',
      outline: 'bg-transparent border border-surface-container-highest text-on-surface hover:bg-surface-container hover:border-outline-variant',
      ghost: 'bg-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container',
      danger: 'bg-error text-on-error hover:bg-error-container shadow-md focus-visible:ring-error',
    };

    const sizes = {
      sm: 'text-xs px-3 py-1.5 min-h-[38px] rounded-lg',
      md: 'text-sm px-4 py-2 min-h-[44px] rounded-xl',
      lg: 'text-base px-6 py-3 min-h-[48px] rounded-xl',
    };

    return (
      <button
        ref={ref}
        className={twMerge(clsx(baseStyles, variants[variant], sizes[size], className))}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && (
          <Loader2 className="w-4 h-4 mr-2 animate-spin text-current" aria-hidden="true" />
        )}
        {!isLoading && leftIcon && <span className="mr-2 inline-flex">{leftIcon}</span>}
        {children}
        {!isLoading && rightIcon && <span className="ml-2 inline-flex">{rightIcon}</span>}
      </button>
    );
  }
);

Button.displayName = 'Button';
