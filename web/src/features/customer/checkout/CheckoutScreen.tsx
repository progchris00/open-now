"use client";

/**
 * C3a Delivery details and C4a Review and place (S2-11.2, S2-12.2,
 * S2-13.2, S2-14.2). Phone: one column, details then review. Desktop: the
 * details on the left and the order summary with the cash box on the right.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAddresses, useSaveAddress, useCodLimit } from "@/api/account";
import { DiscountIdPicker } from "@/features/account/DiscountIdPicker";
import { useForm, useWatch } from "react-hook-form";
import { z } from "@/lib/zod";

import { useMe } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { usePlaceOrder, useQuote } from "@/api/orders";
import type { MapConfig } from "@/components/map/config";
import type { MapDriver, MapPoint } from "@/components/map/MapPin";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { useCartStore } from "@/features/customer/cart/store";
import { formatBill, formatPeso, fromCentavos, toCentavos } from "@/lib/money";

import { CashBox } from "./CashBox";
import { ConfirmOrderDialog } from "./ConfirmOrderDialog";
import { apiLines } from "./lines";
import { PinPicker } from "./PinPicker";
import { PlacePicker } from "@/components/places/PlacePicker";

const COMMON_BILLS = [100, 200, 500, 1000];

const detailsSchema = z.object({
  name: z.string().trim().min(1, "Enter your name."),
  barangay: z.string().trim().min(1, "Choose your barangay."),
  // UI15-3: the PSGC barangay from the picker (fills the barangay name).
  place: z.string().optional(),
  street: z.string().trim().min(1, "Enter your street and house number."),
  landmark: z.string().trim().min(1, "Add a landmark the rider can see."),
  note: z.string().trim().max(300).optional(),
});

type Details = z.infer<typeof detailsSchema>;

function billChoices(totalCentavos: number): number[] {
  return COMMON_BILLS.filter((bill) => bill * 100 > totalCentavos);
}

function newOrderKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Phones on a local HTTP origin lack randomUUID; getRandomValues works there.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

type CheckoutScreenProps = {
  /** Tests swap the map; the page uses MapLibre with CARTO tiles (C1). */
  mapDriver?: MapDriver;
  mapConfig?: MapConfig;
};

export function CheckoutScreen({ mapDriver, mapConfig }: CheckoutScreenProps = {}) {
  const router = useRouter();
  const me = useMe();
  const items = useCartStore((state) => state.items);
  const reward = useCartStore((state) => state.reward);
  const shop = useCartStore((state) => state.shop);
  const clear = useCartStore((state) => state.clear);
  const [seniorPwd, setSeniorPwd] = useState(false);
  // P1: cash on delivery, or online to the shop's own QR (required).
  const [method, setMethod] = useState<"cod" | "online" | "downpayment">("cod");
  // C8: the ID the discount is claimed with, and which required parts are missing.
  const [discountId, setDiscountId] = useState<number | null>(null);
  const [idMissing, setIdMissing] = useState(false);
  const [pinMissing, setPinMissing] = useState(false);
  const [bill, setBill] = useState<string>("exact");
  const [otherBill, setOtherBill] = useState("");
  const [key] = useState(newOrderKey);
  const [pickedPin, setPin] = useState<MapPoint | null>(null);
  const addresses = useAddresses(Boolean(me.data));
  const home = addresses.data?.find((row) => row.is_default);
  const defaultPin: MapPoint | null =
    home?.latitude != null && home.longitude != null
      ? { latitude: home.latitude, longitude: home.longitude }
      : null;
  // C2: the checked details wait here while the customer confirms them.
  const [confirming, setConfirming] = useState<Details | null>(null);
  const sending = useRef(false);
  // C7: until the customer moves it, the pin comes from the default address.
  const pin = pickedPin ?? defaultPin;
  const apiPin = pin ? { lat: pin.latitude, lng: pin.longitude } : undefined;
  const place = usePlaceOrder();
  const quote = useQuote(
    items.length ? { lines: apiLines(items), senior_pwd: seniorPwd, pin: apiPin } : null,
  );
  const limit = useCodLimit(quote.data?.shop_id);
  const form = useForm<Details>({ resolver: zodResolver(detailsSchema) });
  const pickedPlace = useWatch({ control: form.control, name: "place" });
  const typedBarangay = useWatch({ control: form.control, name: "barangay" });
  // C7: fill from the default saved address once; "Save this address" keeps a new one.
  const saveAddress = useSaveAddress();
  const [keepAddress, setKeepAddress] = useState(false);
  const filled = useRef(false);
  useEffect(() => {
    if (filled.current || !addresses.data) return;
    filled.current = true;
    const home = addresses.data.find((row) => row.is_default);
    if (me.data?.name && !form.getValues("name")) form.setValue("name", me.data.name);
    if (!home) return;
    form.setValue("barangay", home.barangay ?? "");
    if (home.place) form.setValue("place", home.place);
    form.setValue("street", home.street);
    form.setValue("landmark", home.landmark ?? "");
  }, [addresses.data, me.data, form]);

  if (me.isPending) return <LoadingState />;
  if (!me.data) {
    return (
      <EmptyState title="Sign in with your mobile number to order.">
        <Link
          href="/sign-in?next=/checkout"
          className={buttonVariants({ className: "mt-2" })}
        >
          Sign in to order
        </Link>
      </EmptyState>
    );
  }
  if (items.length === 0 || !shop) {
    return <EmptyState title="Your cart is empty." />;
  }

  const total = quote.data ? toCentavos(quote.data.total) : 0;
  const billCentavos =
    bill === "exact"
      ? total
      : bill === "other"
        ? toCentavos(otherBill || "0")
        : Number(bill) * 100;
  const onlineOk = quote.data?.online_available === true;
  // T2: above the cash limit, pay online in full or a down payment first.
  const codLimit = limit.data ? toCentavos(limit.data.cod_limit) : null;
  const overLimit = codLimit !== null && quote.data !== undefined && total > codLimit;
  const downpaymentCentavos = limit.data
    ? Math.ceil((total * limit.data.downpayment_percent) / 100 / 100) * 100
    : 0;
  const downpayment = method === "downpayment" && onlineOk && overLimit;
  const online = (method === "online" || downpayment) && onlineOk;
  const cashBlocked = overLimit && !online;
  const deliveryFee = quote.data ? toCentavos(quote.data.delivery_fee) : 0;
  // Online pays the shop's part now; cash on delivery needs a bill.
  const billTooSmall = !online && quote.data !== undefined && billCentavos < total;

  const submit = form.handleSubmit((details) => {
    setPinMissing(!pin);
    setIdMissing(seniorPwd && discountId === null);
    if (!pin || (seniorPwd && discountId === null)) return;
    if (billTooSmall || cashBlocked) return;
    place.reset();
    setConfirming(details);
  });

  const confirm = () => {
    const details = confirming;
    if (!details || !apiPin || sending.current) return;
    sending.current = true;
    place.mutate(
      {
        key,
        body: {
          ...details,
          place: details.place || undefined,
          note: details.note ?? "",
          lines: apiLines(items),
          senior_pwd: seniorPwd,
          ...(seniorPwd && discountId !== null ? { discount_id: discountId } : {}),
          bill: fromCentavos(online ? total : billCentavos),
          payment_method: online ? "online" : "cod",
          downpayment,
          ...(reward ? { reward_id: reward.id } : {}),
          ...(quote.data ? { expected_total: quote.data.total } : {}),
          pin: apiPin,
        },
      },
      {
        onSuccess: (order) => {
          if (keepAddress) {
            saveAddress.mutate({
              body: {
                label: "home",
                barangay: details.barangay,
                ...(details.place ? { place: details.place } : {}),
                street: details.street,
                landmark: details.landmark ?? "",
                ...(pin ? { latitude: pin.latitude, longitude: pin.longitude } : {}),
              },
            });
          }
          clear();
          router.push(`/orders/${order.id}`);
        },
        onError: () => void quote.refetch(),
        onSettled: () => {
          sending.current = false;
        },
      },
    );
  };

  const errors = form.formState.errors;
  return (
    <form
      noValidate
      onSubmit={submit}
      className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_26rem] xl:items-start"
    >
      <Card className="grid gap-4">
        <h1 className="text-2xl font-bold">Delivery details</h1>
        <p className="text-muted">Texts go to {me.data.mobile}.</p>
        <Field label="Full name" error={errors.name?.message}>
          <Input autoComplete="name" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
        </Field>
        <PlacePicker
          value={pickedPlace}
          error={errors.barangay?.message}
          onChange={(picked) => {
            form.setValue("place", picked?.code);
            form.setValue("barangay", picked?.name ?? "", { shouldValidate: form.formState.isSubmitted });
          }}
        />
        {!pickedPlace && typedBarangay && (
          <p className="text-sm text-muted">Saved as “{typedBarangay}”. Choose it from the list to make it exact.</p>
        )}
        <Field label="Street and house number" error={errors.street?.message}>
          <Input
            autoComplete="street-address"
            aria-invalid={Boolean(errors.street)}
            {...form.register("street")}
          />
        </Field>
        <Field
          label="Landmark"
          hint="Something the rider can see, like a blue gate or a sari-sari store."
          error={errors.landmark?.message}
        >
          <Input aria-invalid={Boolean(errors.landmark)} {...form.register("landmark")} />
        </Field>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={keepAddress}
            onChange={(event) => setKeepAddress(event.target.checked)}
          />
          Save this address
        </label>
        <Field label="Note for the rider (optional)">
          <Textarea rows={2} {...form.register("note")} />
        </Field>
        {quote.data?.shop_location && (
          <PinPicker
            driver={mapDriver}
            config={mapConfig}
            center={{
              latitude: quote.data.shop_location.lat,
              longitude: quote.data.shop_location.lng,
            }}
            pin={pin}
            onPinChange={setPin}
            shopName={shop.name}
            distanceKm={quote.data.distance_km}
            far={quote.data.far}
            undeliverable={quote.data.undeliverable_reason}
          />
        )}
      </Card>

      <Card className="grid gap-4 xl:sticky xl:top-24">
        <h2 className="text-xl font-bold">Review and place</h2>
        <div>
          <p className="font-bold">{shop.name}</p>
          <ul className="text-sm text-muted">
            {items.map((item) => (
              <li key={item.key}>
                {item.quantity} × {item.name}
                {item.optionNames.length > 0 && ` (${item.optionNames.join(", ")})`}
              </li>
            ))}
          </ul>
          <Link href="/cart" className="text-sm font-bold text-brand underline">
            Edit
          </Link>
        </div>

        {quote.isPending && <LoadingState label="Working out the total…" />}
        {quote.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(quote.error, "The total could not be worked out.")}
          </p>
        )}
        {quote.data && <CashBox quote={quote.data} />}

        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={seniorPwd}
            onChange={(event) => setSeniorPwd(event.target.checked)}
            className="mt-1 size-4 accent-brand"
          />
          <span>
            Senior or PWD discount
          </span>
        </label>
        {seniorPwd && <DiscountIdPicker value={discountId} onChange={setDiscountId} />}
        {seniorPwd && idMissing && (
          <p role="alert" className="text-danger">
            Choose or upload your Senior or PWD ID for the discount.
          </p>
        )}
        {pinMissing && (
          <p role="alert" className="text-danger">
            Put the pin on your house on the map.
          </p>
        )}

        {reward && (
          <p role="note" className="rounded-control bg-canvas p-3">
            Balik Suki reward: {reward.name}, free ({reward.points} points).
          </p>
        )}

        <fieldset className="grid gap-2">
          <legend className="mb-1 font-bold">Payment method</legend>
          {limit.data && (
            <p role="note" className="text-sm text-muted">
              {limit.data.message}
            </p>
          )}
          {cashBlocked && (
            <p role="alert" className="text-danger">
              {onlineOk
                ? `Orders above ${formatPeso(limit.data?.cod_limit ?? "0")} need online payment or a down payment.`
                : `Orders above ${formatPeso(limit.data?.cod_limit ?? "0")} need online payment, and this shop doesn't take it yet.`}
            </p>
          )}
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="method"
              checked={!online}
              onChange={() => setMethod("cod")}
              className="accent-brand"
            />
            Cash on delivery
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="method"
              checked={online && !downpayment}
              disabled={!onlineOk}
              onChange={() => setMethod("online")}
              className="accent-brand"
            />
            Online payment (GCash, Maya)
          </label>
          {overLimit && onlineOk && (
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="method"
                checked={downpayment}
                onChange={() => setMethod("downpayment")}
                className="accent-brand"
              />
              Down payment of {formatPeso(fromCentavos(downpaymentCentavos))} online, the rest in cash
            </label>
          )}
          {quote.data && !onlineOk && (
            <p className="text-sm text-muted">This shop doesn&apos;t accept online payment yet.</p>
          )}
          {online && (
            <div className="grid gap-1 rounded-control border border-line p-3 text-sm">
              <p>
                After the shop accepts, you pay the shop directly with its own QR on your order
                page. Openow never holds your money.
              </p>
              <p>Have {formatPeso(fromCentavos(deliveryFee))} in cash for the rider&apos;s delivery fee.</p>
              <p>If the rider can&apos;t reach you, the shop keeps the payment.</p>
            </div>
          )}
        </fieldset>

        <fieldset className={online ? "hidden" : "grid gap-2"}>
          <legend className="mb-1 font-bold">Your bill</legend>
          <div className="flex flex-wrap gap-2">
            {[
              ["exact", "Exact amount"],
              ...billChoices(total).map((value) => [String(value), formatBill(value)]),
              ["other", "Other"],
            ].map(([value, label]) => (
              <label
                key={value}
                className="flex items-center gap-2 rounded-control border border-line px-3 py-2"
              >
                <input
                  type="radio"
                  name="bill"
                  value={value}
                  checked={bill === value}
                  onChange={() => setBill(value)}
                  className="accent-brand"
                />
                {label}
              </label>
            ))}
          </div>
          {bill === "other" && (
            <Field label="Bill amount" error={billTooSmall ? "The bill must cover the total." : undefined}>
              <Input
                inputMode="decimal"
                value={otherBill}
                onChange={(event) => setOtherBill(event.target.value)}
              />
            </Field>
          )}
          {quote.data && !billTooSmall && (
            <p className="font-bold">
              Your change: {formatPeso(fromCentavos(billCentavos - total))}
            </p>
          )}
        </fieldset>

        <Button
          type="submit"
          size="lg"
          disabled={
            place.isPending || !quote.data || quote.isError || quote.data.deliverable === false
          }
        >
          {place.isPending
            ? "Placing…"
            : `Place order${quote.data ? ` · ${formatPeso(quote.data.total)}` : ""}`}
        </Button>
        <p className="text-sm text-muted">Cash on delivery only. Pay the rider at the door.</p>
      </Card>
      {confirming && quote.data && (
        <ConfirmOrderDialog
          details={confirming}
          mobile={me.data.mobile}
          shopName={shop.name}
          items={items}
          quote={quote.data}
          bill={fromCentavos(billCentavos)}
          change={fromCentavos(billCentavos - total)}
          seniorPwd={seniorPwd}
          pin={pin}
          mapDriver={mapDriver}
          mapConfig={mapConfig}
          placing={place.isPending}
          error={place.error}
          onEdit={() => setConfirming(null)}
          onConfirm={confirm}
        />
      )}
    </form>
  );
}
