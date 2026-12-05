import { Suspense } from "react";
import { FleetApp } from "../../components/FleetApp";

export default function FleetPage() {
  return (
    <Suspense fallback={null}>
      <FleetApp />
    </Suspense>
  );
}
