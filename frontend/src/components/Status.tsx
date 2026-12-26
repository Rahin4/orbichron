import type { ReactNode } from 'react';
import { friendlyError } from '../api/client';

/** Show a helpful message for a network failure instead of the raw
 *  browser text ("Failed to fetch"). */
export function friendlyMessage(error: unknown): string {
  return error instanceof TypeError ? friendlyError(error) : error instanceof Error ? error.message : 'Unknown error';
}

export function Loading({ label = 'Loading data…' }: { label?: string }) {
  return (
    <div className="state state-loading" role="status">
      <span className="spinner" aria-hidden="true" />
      {label}
    </div>
  );
}

export function ErrorBox({
  message,
  onRetry,
}: {
  message: string | Error | null | undefined;
  onRetry?: () => void;
}) {
  const text = friendlyMessage(message ?? 'Unknown error');
  return (
    <div className="state state-error" role="alert">
      <p>
        <strong>Could not load data.</strong> {text}
      </p>
      {onRetry ? (
        <button type="button" className="btn" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="state state-empty">{children}</div>;
}

export function ChartSkeleton({ height = 420, label = 'Loading chart…' }: { height?: number; label?: string }) {
  return (
    <div className="chart-skeleton" style={{ height }} role="status">
      <span className="spinner" aria-hidden="true" />
      {label}
    </div>
  );
}
