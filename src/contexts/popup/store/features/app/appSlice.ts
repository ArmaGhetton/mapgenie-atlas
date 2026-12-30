import { createSlice } from "@reduxjs/toolkit";
import { compareVersions, displayVersion } from "@/common/version";
import { createAppAsyncThunk } from "../../typed";
import { toastr } from "@/common/notify";
import { t } from "@/common/i18n";

export interface AppState {
  version: string;
  latest: string;
  displayVersion: string;
  isDevBuild: boolean;
  needsUpdate: boolean;
  author: string;
  homepage: string;
  connected: boolean;
  loading: boolean;
  enabled: boolean;
}

const initialState: AppState = {
  version: import.meta.env.PKG_VERSION,
  latest: import.meta.env.PKG_VERSION,
  displayVersion: displayVersion(
    import.meta.env.PKG_VERSION,
    import.meta.env.DEV
  ),
  isDevBuild: import.meta.env.DEV,
  needsUpdate: false,
  author: import.meta.env.PKG_AUTHOR,
  homepage: import.meta.env.PKG_HOMEPAGE,
  connected: false,
  loading: true,
  enabled: true,
};

export const fetchIsAppEnabledAsync = createAppAsyncThunk<boolean>(
  "app/fetchIsAppEnabled",
  async (_, { extra: { services } }) => {
    try {
      return services.background.getExtensionEnabled();
    } catch (e) {
      toastr.error(t("toast.error"), t("toast.enabledGet"));
      logger.error("Failed to get is extension enabled status", e);
      return false;
    }
  }
);

export const setIsAppEnabledAsync = createAppAsyncThunk<void, boolean>(
  "app/setIsAppEnabled",
  async (enabled, { extra: { services } }) => {
    try {
      await services.background.setExtensionEnabled(enabled);
    } catch (e) {
      toastr.error(t("toast.error"), t("toast.enabledSet"));
      logger.error("Failed to set is extension enabled status", e);
    }
  }
);

const LATEST_VERSION_CACHE_KEY = "fmg:latest-version";
const LATEST_VERSION_TTL_MS = 6 * 60 * 60 * 1000;

interface LatestVersionCache {
  at: number;
  version?: string;
  failed?: boolean;
}

const readLatestVersionCache = (): LatestVersionCache | null => {
  try {
    const raw = localStorage.getItem(LATEST_VERSION_CACHE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as LatestVersionCache;
    if (!parsed || typeof parsed.at !== "number") return null;
    if (Date.now() - parsed.at > LATEST_VERSION_TTL_MS) return null;

    return parsed;
  } catch {
    return null;
  }
};

const writeLatestVersionCache = (cache: LatestVersionCache) => {
  try {
    localStorage.setItem(LATEST_VERSION_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Storage may be unavailable; the check simply runs again next time.
  }
};

export const fetchLatestVersionAsync = createAppAsyncThunk<string>(
  "app/fetchLatestVersion",
  async (_, { getState }) => {
    const cached = readLatestVersionCache();
    if (cached) {
      // A cached success gives the latest known tag; a cached failure just
      // falls back to the installed version until the TTL expires.
      return cached.failed
        ? selectAppVersion(getState())
        : cached.version ?? selectAppVersion(getState());
    }

    try {
      const homepage = selectAppHomepage(getState());
      const { pathname } = new URL(homepage);

      const url = new URL("https://api.github.com");
      url.pathname = "/repos" + pathname + "/releases/latest";

      const res = await fetch(url.toString());
      if (!res.ok) {
        // The anonymous GitHub API allows 60 requests per hour per IP.
        throw new Error(`GitHub API responded with ${res.status}`);
      }

      const json: { tag_name?: unknown } = await res.json();
      if (typeof json.tag_name !== "string") {
        throw new Error("GitHub API did not return a release tag");
      }

      logger.debug(json.tag_name);

      const version = json.tag_name
        .replace(/^v/, "")
        .replace(/-[\w]+(\.\d+)?$/, "");

      writeLatestVersionCache({ at: Date.now(), version });
      return version;
    } catch (e) {
      // An update check is a nice-to-have: never show an error notice for it
      // and do not retry on every popup open — wait for the cache TTL.
      logger.warn("Could not check the latest version; will retry later.", e);
      writeLatestVersionCache({ at: Date.now(), failed: true });
      return selectAppVersion(getState());
    }
  }
);

export const reloadActiveTabAsync = createAppAsyncThunk<void>(
  "app/reloadActiveTab",
  async (_, { extra: { services } }) => {
    try {
      await services.background.reloadActiveTab();
    } catch (e) {
      toastr.error(t("toast.error"), t("toast.tabReload"));
      logger.error("Failed to reload active tab", e);
    }
  }
);

export const updateConnectedStatusAsync = createAppAsyncThunk(
  "app/fetchConnectedStatus",
  async (_, { extra: { services } }) => {
    try {
      await services.page.ping();
      return true;
    } catch (e) {
      // The popup can be opened outside MapGenie, or the page script may not
      // be ready yet. That is a normal "disconnected" state, not an error.
      logger.debug("Page is not connected", e);
      return false;
    }
  }
);

export const injectIconFontAsync = createAppAsyncThunk(
  "app/injectIconFont",
  async (_) => {
    try {
      await injectStyle("/assets/fmg-icons.css");
    } catch (e) {
      toastr.error(t("toast.error"), t("toast.iconFont"));
      logger.error("Failed to inject icon font", e);
    }
  }
);

export const closeWindowAsync = createAppAsyncThunk(
  "app/closeWindow",
  async (_, { extra: { services } }) => {
    if (window.self !== window.top) {
      await services.extension.closePopup();
    } else {
      window.close();
    }
  }
);

export const appSlice = createSlice({
  name: "app",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchIsAppEnabledAsync.fulfilled, (state, action) => {
        state.enabled = action.payload;
      })
      .addCase(setIsAppEnabledAsync.fulfilled, (state, action) => {
        state.enabled = !state.enabled;
      })
      .addCase(fetchLatestVersionAsync.fulfilled, (state, action) => {
        state.latest = action.payload;
        state.needsUpdate = compareVersions(state.latest, state.version) > 0;
      })
      .addCase(updateConnectedStatusAsync.pending, (state, action) => {
        state.connected = false;
      })
      .addCase(updateConnectedStatusAsync.fulfilled, (state, action) => {
        state.connected = Boolean(action.payload);
      })
      .addCase(injectIconFontAsync.fulfilled, (state) => {
        state.loading = false;
      });
  },
  selectors: {
    selectAppEnabled: (state) => state.enabled,
    selectAppVersion: (state) => state.version,
    selectAppLatestVersion: (state) => state.latest,
    selectAppDisplayVersion: (state) => state.displayVersion,
    selectAppIsDevBuild: (state) => state.isDevBuild,
    selectAppNeedsUpdate: (state) => state.needsUpdate,
    selectAppAuthor: (state) => state.author,
    selectAppHomepage: (state) => state.homepage,
    selectAppConnected: (state) => state.connected,
    selectAppLoading: (state) => state.loading,
  },
});

export const {} = appSlice.actions;

export const {
  selectAppEnabled,
  selectAppVersion,
  selectAppLatestVersion,
  selectAppDisplayVersion,
  selectAppIsDevBuild,
  selectAppNeedsUpdate,
  selectAppAuthor,
  selectAppHomepage,
  selectAppConnected,
  selectAppLoading,
} = appSlice.selectors;

export default appSlice.reducer;
