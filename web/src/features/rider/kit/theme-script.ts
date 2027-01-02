/**
 * UI41: the rider theme script, run inline before paint so the night theme
 * never flashes white. Kept out of the "use client" theme module so the
 * server layout can import the text. Keep in step with applyTheme.
 */
export const THEME_KEY = "openow-rider-theme";

export const THEME_SCRIPT = `try{var c=localStorage.getItem("${THEME_KEY}");var n=c==="night"||(c!=="day"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.riderTheme=n?"night":"day";document.documentElement.dataset.app="rider"}catch(e){}`;
