"use client";

import { Button, Empty } from "@/components/ui";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return <main className="grid min-h-[70dvh] place-items-center"><Empty as="h1" icon="cross" title="This page could not be opened"><p>Your data is safe. Check your internet connection, then try again.</p><Button onClick={() => retry()}>Try again</Button></Empty></main>;
}
