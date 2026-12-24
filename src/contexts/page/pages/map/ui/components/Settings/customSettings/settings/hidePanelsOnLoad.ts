import { t } from "@/common/i18n";

import { CustomSetting, StorageEntry } from "../customSetting";

const STORAGE_KEY = "hide_panels_on_load";

/**
 * Collapses the site's left and right sidebars as soon as a map loads, so the
 * map itself fills the screen. The edge arrows stay in place and reopen the
 * panels at any time. The preference is shared across games because it is
 * about the screen, not about a particular map.
 */
export class HidePanelsOnLoadSetting extends CustomSetting {
  public get label() {
    return t("settings.hidePanelsOnLoad");
  }

  public get note() {
    return t("settings.hidePanelsOnLoadNote");
  }

  private setting!: StorageEntry<boolean>;

  public get enabled() {
    return this.setting?.value === true;
  }

  private panels() {
    return [
      document.querySelector<HTMLElement>("#left-sidebar"),
      document.querySelector<HTMLElement>("#right-sidebar"),
    ].filter((panel): panel is HTMLElement => Boolean(panel));
  }

  private async waitForPanels(timeout = 20000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const panels = this.panels();
      if (panels.length > 0) return panels;
      await new Promise((resolve) => window.setTimeout(resolve, 150));
    }
    return [];
  }

  private setClosed(panel: HTMLElement, closed: boolean) {
    // The site toggles the "closed" class on its sidebar arrow handler; doing
    // the same keeps its slide animation and leaves the arrow working.
    panel.classList.toggle("closed", closed);
  }

  private async hidePanels() {
    const panels = await this.waitForPanels();
    if (panels.length === 0) return;

    for (const panel of panels) this.setClosed(panel, true);
  }

  private showPanels() {
    for (const panel of this.panels()) this.setClosed(panel, false);
  }

  public async init() {
    this.setting = StorageEntry.get<boolean>("common", STORAGE_KEY);

    await this.waitForGameId();
    await this.waitForMapManager();
    await this.waitForMapLoaded();
  }

  public async load() {
    if (this.setting.value === true) await this.hidePanels();
  }

  protected enable(): void {
    this.setting.value = true;
    void this.hidePanels();
  }

  protected disable(): void {
    this.setting.value = false;
    this.showPanels();
  }
}
