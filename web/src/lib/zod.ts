/**
 * UI30-3: zod without its eval probe. zod checks whether `new Function`
 * works to compile faster checks; our Content-Security-Policy forbids
 * eval, so it would show up as a violation. Import `z` from here.
 */
import { z } from "zod";

z.config({ jitless: true });

export { z };
