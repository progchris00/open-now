"use client";

/** M1a/M1b: sign up a shop. No business papers; the ID photo comes next. */
import Link from "next/link";

import { cn } from "@/lib/cn";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "@/lib/zod";

import { useAreas, useCategories } from "@/api/catalog";
import { errorMessage } from "@/api/client";
import { useSignUpShop } from "@/api/merchant";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PlacePicker } from "@/components/places/PlacePicker";
import { Field, Input, Select } from "@/components/ui/field";

const schema = z.object({
  name: z.string().trim().min(1, "Enter the shop name."),
  category: z.string().min(1, "Pick what you sell."),
  area: z.string().min(1, "Pick your town."),
  barangay: z.string().trim().min(1, "Choose the barangay."),
  // UI15-3: the PSGC barangay from the picker (fills the barangay name).
  place: z.string().optional(),
  street: z.string().trim().min(1, "Enter the street."),
  landmark: z.string().trim().min(1, "Add a landmark riders can find."),
});

type Values = z.infer<typeof schema>;

/** UI87-3: what happens, in order (the first is this form). */
const STEPS: [string, string][] = [
  ["Your shop", "Name, category and where customers find you."],
  ["Photo of a valid ID", "Only Openow admins can see it."],
  ["Openow checks it", "Approved within 1 day."],
  ["You go live", "Customers in your town can order."],
];

export function SignUpForm() {
  const areas = useAreas();
  const categories = useCategories();
  const signUp = useSignUpShop();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { category: "", area: "" },
  });
  const pickedPlace = useWatch({ control: form.control, name: "place" });
  const errors = form.formState.errors;

  const submit = form.handleSubmit((values) => {
    const area = areas.data?.find((item) => String(item.id) === values.area);
    if (!area) return;
    signUp.mutate({
      ...values,
      place: values.place || undefined,
      area: area.id,
      // The town center until the shop sets a map pin.
      lat: area.lat,
      lng: area.lng,
    });
  });

  return (
    // UI87-3: onboarding on its own page: the logo, "Sell on Openow" and the four
    // steps (this one current) on the left; the form on the right.
    <div className="mx-auto grid min-h-dvh w-full max-w-6xl content-start gap-8 px-6 py-6 sm:px-10 lg:py-10">
      <Link href="/" aria-label="Openow home" className="w-fit rounded-control py-1">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
        <img src="/admin/logo/openow-logo-light.png" alt="Openow" width={130} height={28} className="h-7 w-auto" />
      </Link>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start lg:gap-14">
      <div className="grid gap-6 lg:sticky lg:top-10">
        <div className="grid gap-2">
          <h1 className="text-[2.25rem] leading-[1.05] font-extrabold tracking-tight sm:text-[3rem]">Sell on Openow</h1>
          <p className="text-[1.0625rem] text-muted">
            No business papers needed: your shop details and a photo of a valid ID.
            Customers pay cash on delivery.
          </p>
        </div>
        <ol aria-label="How it works" className="grid gap-0">
          {STEPS.map(([title, text], index) => (
            <li
              key={title}
              aria-current={index === 0 ? "step" : undefined}
              className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-4 pb-6 last:pb-0"
            >
              {index < STEPS.length - 1 && <span aria-hidden="true" className="absolute top-8 bottom-0 left-4 w-px -translate-x-1/2 bg-line" />}
              <span
                aria-hidden="true"
                className={cn(
                  "r-num grid size-8 place-items-center rounded-full text-sm font-bold",
                  index === 0 ? "bg-brand text-white" : "bg-surface text-muted ring-1 ring-line",
                )}
              >
                {index + 1}
              </span>
              <span className="grid gap-0.5 pt-1">
                <span className={cn("font-semibold", index === 0 ? "text-ink" : "text-muted")}>{title}</span>
                <span className="text-sm text-muted">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <Card className="grid gap-4 p-6 sm:p-8">
        <h2 className="text-2xl font-bold">Your shop</h2>
        <form noValidate onSubmit={submit} className="grid gap-4">
          <Field label="Shop name" error={errors.name?.message}>
            <Input aria-invalid={Boolean(errors.name)} {...form.register("name")} />
          </Field>
          <Field label="Category" error={errors.category?.message}>
            <Select {...form.register("category")}>
              <option value="">Choose…</option>
              {categories.data?.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Town" error={errors.area?.message}>
            <Select {...form.register("area")}>
              <option value="">Choose…</option>
              {areas.data?.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <PlacePicker
            value={pickedPlace}
            error={errors.barangay?.message}
            onChange={(picked) => {
              form.setValue("place", picked?.code);
              form.setValue("barangay", picked?.name ?? "", { shouldValidate: form.formState.isSubmitted });
            }}
          />
          <Field label="Street" error={errors.street?.message}>
            <Input {...form.register("street")} />
          </Field>
          <Field label="Landmark" error={errors.landmark?.message}>
            <Input {...form.register("landmark")} />
          </Field>
          {signUp.isError && (
            <p role="alert" className="text-danger">
              {errorMessage(signUp.error, "Your shop could not be signed up. Try again.")}
            </p>
          )}
          <Button type="submit" size="lg" disabled={signUp.isPending}>
            {signUp.isPending ? "Sending…" : "Sign up my shop"}
          </Button>
        </form>
      </Card>
      </div>
    </div>
  );
}
