import { existsSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { InstallButton } from "@/components/device";
import { Site } from "@/components/site";
import { PageHead, Panel } from "@/components/ui";

export const metadata: Metadata = { title: "Get the app" };
const Steps = ({ list }: { list: string[] }) => <ol className="list-decimal space-y-1.5 pl-5 text-ink-2">{list.map((t) => <li key={t}>{t}</li>)}</ol>;

export default function Install() {
  const apk = existsSync(path.join(process.cwd(), "public", "download", "laundrypro.apk"));
  return (
    <Site>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <PageHead title="Get the app" />
        <p className="mb-6 max-w-xl text-lg text-ink-2">The app uses the same login and shows the same orders as this site. It also sends you a message when something changes.</p>
        <div className="grid gap-4">
          <InstallButton />
          {apk && (
            <Panel title="Android app file">
              <a href="/download/laundrypro.apk" download className="mb-4 inline-flex min-h-11 items-center rounded-xl bg-neel px-4 font-medium text-on-neel hover:bg-neel-hover">Download for Android</a>
              <Steps list={["Open the downloaded file.", "If your phone asks, allow installing from this source.", "Tap Install, then open the app and log in."]} />
            </Panel>
          )}
          <Panel title="iPhone and iPad"><Steps list={["Open this site in Safari.", "Tap the Share button.", "Choose Add to Home Screen, then tap Add."]} /></Panel>
        </div>
      </div>
    </Site>
  );
}
