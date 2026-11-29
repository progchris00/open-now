"use client";

import { useState } from "react";

import { MapPin, type MapPoint } from "./MapPin";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";


const MANILA: MapPoint = { latitude: 14.5995, longitude: 120.9842 };


type DeliveryDetailsScreenProps = {
  tilesUrl: string;
};


export function DeliveryDetailsScreen({ tilesUrl }: DeliveryDetailsScreenProps) {
  const [point, setPoint] = useState(MANILA);

  return (
    <main className="mx-auto min-h-screen w-full max-w-[90rem] p-4 md:p-6 xl:p-10">
      <header className="mb-6 max-w-3xl">
        <p className="mb-3 text-sm font-extrabold tracking-widest text-brand uppercase">
          Delivery details
        </p>
        <h1 className="text-4xl leading-none font-bold tracking-tight md:text-6xl xl:text-7xl">
          Where should we deliver?
        </h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-muted">
          Add your address, then drag the pin to the exact entrance the rider
          should use.
        </p>
      </header>
      <div className="grid gap-5 md:grid-cols-[minmax(17rem,0.82fr)_minmax(0,1.18fr)] md:items-start md:gap-6 xl:grid-cols-[minmax(22rem,0.72fr)_minmax(42rem,1.28fr)] xl:gap-12">
        <form
          aria-label="Delivery address"
          className="order-2 grid gap-4 rounded-card border border-line bg-surface p-5 md:order-1 xl:p-8"
          onSubmit={(event) => event.preventDefault()}
        >
          <Field label="Full name">
            <Input autoComplete="name" name="name" required />
          </Field>
          <Field label="Mobile number">
            <Input autoComplete="tel" inputMode="tel" name="phone" required />
          </Field>
          <Field label="Street and building">
            <Input autoComplete="street-address" name="street" required />
          </Field>
          <Field label="Barangay">
            <Input name="barangay" required />
          </Field>
          <Field label="Delivery note">
            <Textarea name="note" rows={3} />
          </Field>
          <p aria-live="polite" className="text-sm leading-normal text-muted">
            Pin: {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
          </p>
          <Button type="submit" variant="dark" disabled>
            Save delivery address
          </Button>
          <p className="text-sm leading-normal text-muted">
            This preview keeps the selected pin on this page. Address saving
            will be available in the next delivery-details update.
          </p>
        </form>
        <div className="order-1 h-44 w-full md:sticky md:top-6 md:order-2 md:h-[clamp(28rem,66vh,38rem)] xl:h-[min(68vh,44rem)]">
          <MapPin
            initialPoint={MANILA}
            onPointChange={setPoint}
            tilesUrl={tilesUrl}
          />
        </div>
      </div>
    </main>
  );
}
