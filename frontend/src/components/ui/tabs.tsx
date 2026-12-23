'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export interface TabItem<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

interface TabsBarProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export function TabsBar<T extends string>({ items, value, onChange, className }: TabsBarProps<T>) {
  return (
    <div
      role="tablist"
      className={cn('grid gap-1 rounded-xl border border-border bg-card p-1', className)}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <Button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            variant={active ? 'default' : 'ghost'}
            size="sm"
            onClick={() => onChange(item.value)}
            className="h-9 text-xs font-semibold"
          >
            {item.icon}
            <span>{item.label}</span>
          </Button>
        );
      })}
    </div>
  );
}
