/**
 * UI15-3: a small fake PSGC list for tests (served by the default MSW
 * handlers) and a helper to choose a barangay in a PlacePicker.
 */
import { screen, within } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";

export const AKLAN = { code: "060400000", name: "Aklan" };
export const KALIBO = { code: "060412000", name: "Kalibo", kind: "municipality" };
export const POBLACION = { code: "060412013", name: "Poblacion" };
export const ANDAGAW = { code: "060412001", name: "Andagaw" };

export const PLACES = {
  provinces: [AKLAN, { code: "130000000", name: "Metro Manila" }],
  cities: { [AKLAN.code]: [KALIBO] } as Record<string, (typeof KALIBO)[]>,
  barangays: { [KALIBO.code]: [ANDAGAW, POBLACION] } as Record<string, (typeof POBLACION)[]>,
};

/** Province → City → Barangay, by visible names. */
export async function pickPlace(user: ReturnType<typeof userEvent.setup>, barangay = "Poblacion", province = "Aklan", city = "Kalibo") {
  const choose = async (label: string, option: string) => {
    const box = await screen.findByRole("combobox", { name: label });
    await user.selectOptions(box, await within(box).findByRole("option", { name: option }));
  };
  await choose("Province", province);
  await choose("City / Municipality", city);
  await choose("Barangay", barangay);
}
