import { connection } from "next/server";

import { DeliveryDetailsScreen } from "../../components/map/DeliveryDetailsScreen";


export default async function DeliveryDetailsPage() {
  await connection();
  return <DeliveryDetailsScreen />;
}
