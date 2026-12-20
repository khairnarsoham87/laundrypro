import { ButtonLink, Empty } from "@/components/ui";

export default function NotFound() {
  return <main className="grid min-h-[70dvh] place-items-center"><Empty as="h1" icon="hanger" title="This page is not here"><p>It may have been removed, or the link is not complete.</p><ButtonLink href="/">Go to the home page</ButtonLink></Empty></main>;
}
