export function mountNavigation() {
  const header = document.querySelector(".site-header");
  const navigation = header?.querySelector(".app-shell__navigation");
  const preferences = header?.querySelector(".app-shell__tools");
  const trigger = header?.querySelector<HTMLButtonElement>('[aria-controls="site-drawer"]');
  const drawer = header?.querySelector<HTMLDialogElement>("#site-drawer");
  const footer = document.querySelector(".site-footer");
  if (!header || !navigation || !preferences || !trigger || !drawer?.showModal || !footer) return;

  // Move the existing controls so the selected theme, locale and event bindings survive resizing.
  const compact = matchMedia("(max-width: 700px)");
  const place = () => {
    const focused = document.activeElement;
    if (compact.matches) {
      trigger.hidden = false;
      drawer.append(navigation, preferences, footer);
      if (drawer.contains(focused)) trigger.focus({ preventScroll: true });
    } else if (drawer.contains(navigation)) {
      const restore = drawer.open || focused === trigger;
      drawer.close();
      trigger.before(navigation, preferences);
      document.querySelector("#site-content, #preview-content")?.after(footer);
      trigger.hidden = true;
      if (restore) {
        const target = focused instanceof HTMLElement && (navigation.contains(focused) || preferences.contains(focused))
          ? focused : navigation.querySelector<HTMLElement>("[aria-current]") ?? navigation.querySelector("a");
        target?.focus({ preventScroll: true });
      }
    }
  };
  trigger.addEventListener("click", () => {
    drawer.showModal();
    trigger.setAttribute("aria-expanded", "true");
  });
  drawer.querySelector("button")?.addEventListener("click", () => drawer.close());
  // The destination document opens with its drawer closed. Move the highlight
  // inside the outgoing drawer while its destination links are still visible.
  let pending: Animation | undefined;
  navigation.addEventListener("click", event => {
    if (!(event instanceof MouseEvent) || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !drawer.open ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    const active = navigation.querySelector<HTMLAnchorElement>("a[aria-current]");
    if (!active || !link || link === active || link.origin !== location.origin ||
        link.target || link.hasAttribute("download")) return;
    const from = active.getBoundingClientRect();
    const to = link.getBoundingClientRect();
    pending?.cancel();
    const slide = active.animate([
      { transform: "translate(0, 0)" },
      { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px)` },
    ], { pseudoElement: "::before", duration: 160, easing: "ease-out", fill: "forwards" });
    event.preventDefault();
    pending = slide;
    slide.finished.then(() => location.assign(link.href), () => {});
  });
  drawer.addEventListener("close", () => pending?.cancel());
  window.addEventListener("pageshow", () => pending?.cancel());
  drawer.addEventListener("close", () => trigger.setAttribute("aria-expanded", String(drawer.open)));
  drawer.addEventListener("click", event => {
    if (event.target !== drawer) return;
    const rect = drawer.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right) drawer.close();
  });
  compact.addEventListener("change", place);
  place();
}

export interface StudioLocale {
  title: string;
  tooLong: string;
  print: string;
  printStarted: string;
  staticNote: string;
  home: string;
  homeLabel: string;
  menu: string;
  close: string;
  version: string;
  items: Array<{ label: string; href: string }>;
}

// Update the original navigation nodes so an open drawer keeps focus and editor state.
export function localizeWorkspace(copy: StudioLocale) {
  const subtitle = document.querySelector<HTMLElement>('.app-shell__brand-copy .sub')!;
  subtitle.textContent = copy.title;
  subtitle.title = copy.staticNote;
  const home = document.querySelector<HTMLAnchorElement>('.app-shell__home')!;
  home.href = copy.home;
  home.setAttribute('aria-label', copy.homeLabel);
  const destinations = document.querySelectorAll<HTMLAnchorElement>('.site-footer__links a');
  const setLink = (link: HTMLAnchorElement, href: string, title: string) => {
    link.href = href;
    link.title = title;
    link.setAttribute('aria-label', title);
  };
  setLink(destinations[0]!, copy.home, copy.homeLabel);
  const menu = document.querySelector<HTMLElement>('.app-shell__navigation')!;
  menu.setAttribute('aria-label', copy.menu);
  document.querySelector('[aria-controls="site-drawer"]')?.setAttribute('aria-label', copy.menu);
  document.querySelector('#site-drawer')?.setAttribute('aria-label', copy.menu);
  document.querySelector('#site-drawer button')?.setAttribute('aria-label', copy.close);
  document.querySelector('.site-drawer__heading strong')!.textContent = copy.menu;
  menu.querySelectorAll('a').forEach((link, index) => {
    const item = copy.items[index]!;
    setLink(link, item.href, item.label);
    link.lastChild!.textContent = item.label;
    setLink(destinations[index + 1]!, item.href, item.label);
    if (link.hasAttribute('aria-current')) {
      document.querySelector('.brand-mode')!.textContent = item.label;
      const url = new URL(item.href, location.href);
      url.search = location.search;
      url.hash = location.hash;
      if (url.href !== location.href) history.replaceState(history.state, '', url);
    }
  });
  const version = document.querySelector<HTMLElement>('.site-footer__version')!;
  const text = version.firstChild!;
  text.textContent = copy.version;
  const tag = version.querySelector('a')!;
  setLink(tag, tag.href, text.textContent);
}
