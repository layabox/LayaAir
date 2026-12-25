import { PAL } from "../../laya/platform/PlatformAdapters";
import { StorageAdapter } from "../../laya/platform/StorageAdapter";

class XiaomiStorageAdapter extends StorageAdapter {
    constructor() {
        super();

        const qg = PAL.g;
        const storageAPIs = ["getStorageSync", "setStorageSync", "removeStorageSync", "clearStorageSync", "getStorageInfoSync"];
        if (!qg || !storageAPIs.every(api => typeof qg[api] === "function"))
            return;

        this._storage = {
            get length() {
                return qg.getStorageInfoSync().keys.length;
            },
            key(index: number): string | null {
                return qg.getStorageInfoSync().keys[index >>> 0] ?? null;
            },
            getItem(key: string): string | null {
                key = String(key);
                const value = qg.getStorageSync(key);
                if (value == null || (value === "" && !qg.getStorageInfoSync().keys.includes(key)))
                    return null;

                return String(value);
            },
            setItem(key: string, value: string): void {
                qg.setStorageSync(String(key), String(value));
            },
            removeItem(key: string): void {
                qg.removeStorageSync(String(key));
            },
            clear(): void {
                qg.clearStorageSync();
            }
        };
        this._supported = true;
    }
}

PAL.register("storage", XiaomiStorageAdapter);
