/** I18N-1: the Tagalog dictionary (ui89 plan, glossary in section 4). English is the key. */
import type { Messages } from "../core";

import { entry } from "./entry";
import { info } from "./info";
import { server } from "./server";
import { shared } from "./shared";
import { ui } from "./ui";

export const SERVER_TEXT: Messages = server;
export const FIL: Messages = { ...shared, ...ui, ...entry, ...info, ...server };
