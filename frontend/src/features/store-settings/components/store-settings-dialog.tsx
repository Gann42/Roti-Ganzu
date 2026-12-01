"use client";

import { Dialog } from "@/components/ui/dialog";
import { useAuth } from "@/features/auth";
import type { StoreSettingItem } from "@/types/store-setting";

import { StoreSettingsForm } from "./store-settings-form";

interface StoreSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (updated: StoreSettingItem) => void;
}

export function StoreSettingsDialog({
  open,
  onOpenChange,
  onSaved,
}: StoreSettingsDialogProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  if (!open) return null;

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title="Pengaturan Toko, Struk & PPN"
      description="Atur aktivasi dan persentase PPN, serta identitas toko yang dicetak pada struk pembelian."
      size="lg"
    >
      <StoreSettingsForm
        canEdit={isAdmin}
        compact
        onCancel={() => onOpenChange(false)}
        onSaved={(updated) => {
          onSaved?.(updated);
          onOpenChange(false);
        }}
      />
    </Dialog>
  );
}
