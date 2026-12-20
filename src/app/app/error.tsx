"use client";

import { Button, Empty } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <main className="grid min-h-[70dvh] place-items-center"><Empty icon="cross" title="This page could not be opened"><p>Your data is safe. Check your internet connection, then try again.</p><Button onClick={reset}>Try again</Button></Empty></main>;
}
