"use client";

import Link from "next/link";
import { ArrowRight, History, Shield, User } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import type { DashboardRecentActivity } from "@/types/dashboard";

interface ActivityLogsFeedProps {
  activities: DashboardRecentActivity[];
}

function getActionBadgeVariant(action: string) {
  if (action.includes("CREATE")) return "default";
  if (action.includes("CHECK_IN")) return "secondary";
  if (action.includes("CHECK_OUT")) return "outline";
  if (action.includes("DELETE") || action.includes("CANCEL")) return "destructive";
  return "secondary";
}

export function ActivityLogsFeed({ activities }: ActivityLogsFeedProps) {
  return (
    <div className="flex flex-col rounded-2xl border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between border-b pb-3">
        <div className="flex items-center gap-2">
          <History className="size-4 text-primary" />
          <h3 className="font-semibold text-foreground">Log Aktivitas Terbaru</h3>
        </div>
        <Button asChild variant="ghost" size="sm" className="h-8 gap-1 text-xs">
          <Link href="/dashboard/activity-logs">
            Semua Log
            <ArrowRight className="size-3.5" />
          </Link>
        </Button>
      </div>

      <div className="mt-3 divide-y">
        {activities.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Belum ada aktivitas yang tercatat.
          </p>
        ) : (
          activities.map((act) => (
            <div key={act.id} className="flex flex-col gap-1 py-3 text-xs first:pt-1 last:pb-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <Badge variant={getActionBadgeVariant(act.action)} className="text-[10px] px-1.5 py-0">
                    {act.action}
                  </Badge>
                  <span className="font-medium text-foreground">
                    {act.entity.toUpperCase()}
                  </span>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {formatDateTime(act.createdAt)}
                </span>
              </div>

              <p className="text-muted-foreground leading-relaxed mt-0.5">
                {act.description || "Tidak ada deskripsi."}
              </p>

              <div className="flex items-center gap-1.5 pt-0.5 text-[11px] text-muted-foreground/80">
                <User className="size-3" />
                <span>{act.user.name}</span>
                <span className="text-muted-foreground/40">•</span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                  <Shield className="size-2.5" />
                  {act.user.role}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
