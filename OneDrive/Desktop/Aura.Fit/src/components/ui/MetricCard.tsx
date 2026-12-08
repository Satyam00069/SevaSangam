import type { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon?: LucideIcon;
  accent?: 'default' | 'primary' | 'success' | 'warning';
}

export function MetricCard({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'default',
}: MetricCardProps) {
  const iconTone =
    accent === 'primary'
      ? 'bg-primary/15 text-primary border-primary/25'
      : accent === 'success'
        ? 'bg-success/15 text-success border-success/25'
        : accent === 'warning'
          ? 'bg-warning/15 text-warning border-warning/25'
          : 'bg-surface-elevated text-muted border-border-strong';

  return (
    <div className="aura-card p-5 transition-colors hover:border-border-strong">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-text tabular-nums">
            {value}
          </p>
        </div>
        {Icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-control border ${iconTone}`}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
        )}
      </div>
      {subtext && <p className="mt-2 text-xs text-muted">{subtext}</p>}
    </div>
  );
}
