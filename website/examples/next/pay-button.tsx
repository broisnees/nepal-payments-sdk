"use client";
import { useState } from "react";
import { pay } from "@/lib/pay";

export function PayButton({ orderId }: { orderId: string }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");

  async function start() {
    setState("busy");
    try {
      await pay(orderId, "esewa");
    } catch {
      setState("error");
    }
  }

  return (
    <button onClick={start} disabled={state === "busy"}>
      {state === "error" ? "Try again" : "Pay with eSewa"}
    </button>
  );
}
