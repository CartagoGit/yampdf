import { applyAppTheme, readAppTheme } from "../../../../libs/app-shell/preferences.service.ts";

applyAppTheme(document.documentElement, readAppTheme());
