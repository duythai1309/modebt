"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
// Dòng tiền now lives inside the combined report page.
export default function Page() {
  const router = useRouter();
  useEffect(() => router.replace("/reports#dong-tien"), [router]);
  return null;
}
