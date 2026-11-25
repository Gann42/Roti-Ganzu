import { apiFetch } from "@/lib/api-client";
import type {
  StoreSettingItem,
  UpdateStoreSettingPayload,
} from "@/types/store-setting";

export function getStoreSetting() {
  return apiFetch<StoreSettingItem>("/store-settings");
}

export function updateStoreSetting(payload: UpdateStoreSettingPayload) {
  return apiFetch<StoreSettingItem>("/store-settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
